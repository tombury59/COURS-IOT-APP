// Frigo connecté (chaîne du froid) - Arduino UNO R4 WiFi + DHT11 - version matériel réel
// Affichage sur la grille de LED de la carte : température, clignote en pré-alerte, "!" en alarme.
//
// Même comportement que la version Wokwi v2 :
//   mesures horodatées, alarme locale (LED + buzzer), capteur de porte, alertes MQTT
// Différences : carte UNO R4 WiFi (bibliothèque WiFiS3), vrai Wi-Fi, secrets dans arduino_secrets.h,
// certificat du broker VÉRIFIÉ (plus de setInsecure).
//
// Bibliothèques à installer (Arduino IDE > Gestionnaire de bibliothèques) :
//   - PubSubClient (Nick O'Leary)
//   - DHT sensor library (Adafruit)  -> accepter aussi "Adafruit Unified Sensor"
//   - NTPClient (Fabrice Weinberg)
//   - ArduinoGraphics (Arduino)

#include <WiFiS3.h>
#include <WiFiSSLClient.h>
#include <WiFiUdp.h>
#include <PubSubClient.h>
#include <NTPClient.h>
#include <DHT.h>
#include "ArduinoGraphics.h"     // doit être inclus AVANT Arduino_LED_Matrix
#include "Arduino_LED_Matrix.h"
#include "arduino_secrets.h"     // SECRET_SSID, SECRET_PASS, SECRET_MQTT_PASS (jamais sur GitHub)
#include "OTAUpdate.h"           // mise à jour à distance (fournie avec le support UNO R4)
#include "ota_root_ca.h"         // certificats racine Let's Encrypt pour le téléchargement HTTPS

// ---------- Version du programme ----------
// À incrémenter à chaque nouvelle version : c'est elle qui prouve qu'une mise à jour OTA a eu lieu.
const char* FW_VERSION = "1.3.1";

// ---------- Connexion ----------
const char* MQTT_HOST = "mqtt.romain-gore.fr";
const int   MQTT_PORT = 8883;
const char* MQTT_USER = "uno-frigo1";   // vous pouvez créer un identifiant "uno-frigo1" dans EMQX

// ---------- Topics (voir TOPICS.md) ----------
const char* TOPIC_TEMP       = "frigo/1/temperature";
const char* TOPIC_STATUS     = "frigo/1/status";
const char* TOPIC_DOOR       = "frigo/1/door";
const char* TOPIC_ALERT_TEMP = "frigo/1/alert/temperature";
const char* TOPIC_ALERT_DOOR = "frigo/1/alert/door";
const char* TOPIC_ALERT_ACK  = "frigo/1/alert/ack";   // réponse de la carte à une commande d'acquittement
const char* TOPIC_CMD        = "frigo/1/cmd";         // commandes envoyées par l'app (ACL : app-frigo seulement)
const char* TOPIC_INFO       = "frigo/1/info";        // version du programme + état de la mise à jour (retenu)
const char* TOPIC_OTA        = "frigo/1/ota";         // ordre de mise à jour (ACL : admin SEULEMENT, pas l'app)
// La carte refuse toute mise à jour qui ne vient pas de NOTRE serveur.
const char* OTA_URL_PREFIX   = "https://mqtt.romain-gore.fr/ota/";

// ---------- Règles métier ----------
// En vrai frigo de pharmacie : 2 à 8 °C. Dans une salle à ~20 °C, l'alarme sonnerait en permanence :
// pour la démo, on prend une plage autour de la température de la salle, et on chauffe le capteur avec les doigts.
#define DEMO_MODE true
#if DEMO_MODE
const float TEMP_MIN = 20.0;
const float TEMP_MAX = 30.0;            // à ajuster : température de la salle + 2 à 3 °C
#else
const float TEMP_MIN = 2.0;
const float TEMP_MAX = 8.0;
#endif
const unsigned long TEMP_ALERT_DELAY_MS = 30UL * 1000;  // démo : 30 s (en vrai : 5 à 15 min)
const unsigned long DOOR_ALERT_DELAY_MS = 20UL * 1000;  // démo : 20 s (en vrai : 1 à 2 min)
const unsigned long MEASURE_PERIOD_MS   = 5000;

// ---------- Broches ----------
const int PIN_DHT    = 2;    // DHT11 : broche S / DATA
const int PIN_DOOR   = 4;    // interrupteur : LOW = porte fermée, HIGH = porte ouverte
const int PIN_BUZZER = 6;    // buzzer Grove (SIG)

DHT dht(PIN_DHT, DHT11);
ArduinoLEDMatrix matrix;
WiFiSSLClient tlsClient;     // TLS avec vérification du certificat du serveur
PubSubClient mqtt(tlsClient);
WiFiUDP ntpUdp;
NTPClient timeClient(ntpUdp, "pool.ntp.org");   // heure UTC

// ---------- État ----------
unsigned long lastMeasure = 0;
unsigned long lastMqttAttempt = 0;
// Reconnexion MQTT avec délai croissant (backoff exponentiel) : chaque tentative BLOQUE la carte
// quelques secondes (connexion TLS qui échoue). Pendant une longue panne, espacer les tentatives
// laisse la carte surveiller (mesures, alarme, buzzer) au lieu d'attendre le réseau.
const unsigned long MQTT_RETRY_MIN_MS = 5000;
const unsigned long MQTT_RETRY_MAX_MS = 60000;
unsigned long mqttRetryDelay = MQTT_RETRY_MIN_MS;
unsigned long lastWifiAttempt = 0;
float lastTemp = NAN;

unsigned long tempOutSince = 0;   // 0 = température dans la plage
bool tempAlarm = false;

bool doorOpen = false;
unsigned long doorOpenSince = 0;
unsigned long lastDoorChange = 0;
bool doorAlarm = false;

bool buzzerOn = false;
// Acquittement : coupe le buzzer d'une alarme EN COURS, sans toucher à l'alarme elle-même
// (la grille LED et les messages MQTT continuent de signaler le problème).
// Remis à false quand l'alarme correspondante se termine : la prochaine alarme sonnera.
bool tempMuted = false;
bool doorMuted = false;

// Mise à jour OTA : l'ordre est reçu dans le callback MQTT mais exécuté dans loop()
// (un téléchargement de plusieurs secondes ne doit pas bloquer le callback).
OTAUpdate ota;
char otaUrl[128] = "";
bool otaPending = false;
// Raison et heure de l'alarme en cours : réutilisées quand on republie l'alerte après un acquittement.
const char* tempReason = "";
const char* doorReason = "";
unsigned long tempAlertTs = 0;
unsigned long doorAlertTs = 0;
String lastFrameKey = "";         // ce qui est affiché sur la grille (évite de redessiner pour rien)

// Point d'exclamation pour la grille 8 x 12
uint8_t FRAME_ALERT[8][12] = {
  {0,0,0,0,0,1,1,0,0,0,0,0},
  {0,0,0,0,0,1,1,0,0,0,0,0},
  {0,0,0,0,0,1,1,0,0,0,0,0},
  {0,0,0,0,0,1,1,0,0,0,0,0},
  {0,0,0,0,0,1,1,0,0,0,0,0},
  {0,0,0,0,0,0,0,0,0,0,0,0},
  {0,0,0,0,0,1,1,0,0,0,0,0},
  {0,0,0,0,0,0,0,0,0,0,0,0}
};

// Heure actuelle en secondes depuis 1970 (UTC). 0 = heure pas encore connue.
unsigned long nowEpoch() {
  unsigned long t = timeClient.getEpochTime();
  return (t > 1700000000UL) ? t : 0;
}

// ---------- File d'attente hors ligne (mesures) ----------
// Pendant une coupure (Wi-Fi ou broker), les mesures sont gardées en RAM puis renvoyées
// à la reconnexion avec leur heure d'origine et "replay":true.
// File circulaire : pleine, elle écrase la plus ancienne (la situation récente compte le plus).
// Limite : en RAM, une coupure de courant vide la file.
const int QUEUE_SIZE = 240;              // 240 x 5 s = 20 min de coupure
const int QUEUE_FLUSH_PER_LOOP = 10;     // renvoi progressif : ne bloque pas la surveillance
struct QueuedMeasure {
  float temp;
  float hum;
  unsigned long ts;       // heure Unix (0 si l'heure NTP n'était pas encore connue)
  unsigned long atMs;     // millis() au moment de la mesure, pour recalculer ts si besoin
};
QueuedMeasure measureQueue[QUEUE_SIZE];
int queueHead = 0;        // index de la plus ancienne mesure
int queueCount = 0;
unsigned long queueDropped = 0;   // mesures perdues car la file était pleine

void enqueueMeasure(float t, float h, unsigned long ts) {
  int tail = (queueHead + queueCount) % QUEUE_SIZE;
  measureQueue[tail] = { t, h, ts, millis() };
  if (queueCount < QUEUE_SIZE) {
    queueCount++;
  } else {
    queueHead = (queueHead + 1) % QUEUE_SIZE;   // pleine : on écrase la plus ancienne
    queueDropped++;
  }
}

// Renvoie au plus QUEUE_FLUSH_PER_LOOP mesures, dans l'ordre chronologique.
void flushQueue() {
  if (queueCount == 0 || !mqtt.connected()) return;
  for (int i = 0; i < QUEUE_FLUSH_PER_LOOP && queueCount > 0; i++) {
    QueuedMeasure& m = measureQueue[queueHead];
    unsigned long ts = m.ts;
    // Mesure prise avant la synchro NTP : on reconstitue son heure à partir de millis().
    if (ts == 0 && nowEpoch() != 0) ts = nowEpoch() - (millis() - m.atMs) / 1000;
    String p = "{\"temp\":" + String(m.temp, 1) + ",\"hum\":" + String(m.hum, 1) +
               ",\"ts\":" + String(ts) + ",\"replay\":true}";
    if (!mqtt.publish(TOPIC_TEMP, p.c_str(), false)) return;   // échec : on réessaiera au tour suivant
    queueHead = (queueHead + 1) % QUEUE_SIZE;
    queueCount--;
    if (queueCount == 0) {
      Serial.print("File d'attente vidée");
      if (queueDropped > 0) { Serial.print(" ("); Serial.print(queueDropped); Serial.print(" mesures perdues, file pleine)"); }
      Serial.println();
      queueDropped = 0;
    }
  }
}

void publishMsg(const char* topic, const String& payload, bool retained) {
  bool online = mqtt.connected();
  if (online) mqtt.publish(topic, payload.c_str(), retained);
  Serial.print(online ? "-> " : "(hors ligne, non envoyé) ");
  Serial.print(topic);
  Serial.print(" ");
  Serial.println(payload);
}

// muted : l'alarme a été acquittée (buzzer coupé). Le message est retenu : l'app retrouve
// donc l'état "acquitté" même après un redémarrage ou un rechargement.
void publishAlert(const char* topic, bool active, const char* reason, bool muted, unsigned long ts) {
  String p = "{\"active\":";
  p += active ? "true" : "false";
  p += ",\"reason\":\"";
  p += reason;
  p += "\",\"muted\":";
  p += muted ? "true" : "false";
  p += ",\"temp\":";
  p += isnan(lastTemp) ? String("null") : String(lastTemp, 1);
  p += ",\"ts\":";
  p += String(ts);
  p += "}";
  publishMsg(topic, p, true);   // retenu : l'app connaît l'état dès qu'elle se connecte
}

void publishDoor() {
  String p = "{\"open\":";
  p += doorOpen ? "true" : "false";
  p += ",\"ts\":";
  p += String(nowEpoch());
  p += "}";
  publishMsg(TOPIC_DOOR, p, true);
}

// Une tentative toutes les 10 s au maximum, sans bloquer la surveillance trop longtemps
void tryConnectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (lastWifiAttempt != 0 && millis() - lastWifiAttempt < 10000) return;
  lastWifiAttempt = millis();
  Serial.print("Connexion Wi-Fi à ");
  Serial.print(SECRET_SSID);
  Serial.print("...");
  WiFi.begin(SECRET_SSID, SECRET_PASS);
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(" OK, IP ");
    Serial.println(WiFi.localIP());
    timeClient.begin();
  } else {
    Serial.println(" échec (nouvel essai dans 10 s)");
  }
}

// Réception d'une commande sur frigo/1/cmd. Format attendu : {"action":"ack_alarm"}
// Toute autre commande est ignorée (journalisée, aucun effet).
// Publie la version et l'état de mise à jour (retenu : l'app et l'admin le voient dès leur connexion).
void publishInfo(const char* otaState) {
  String p = "{\"fw\":\"";
  p += FW_VERSION;
  p += "\",\"wifi_fw\":\"";
  p += WiFi.firmwareVersion();
  p += "\",\"ota\":\"";
  p += otaState;
  p += "\",\"ts\":";
  p += String(nowEpoch());
  p += "}";
  publishMsg(TOPIC_INFO, p, true);
}

// Copie la valeur texte du champ JSON "key" dans out (parseur minimal, sans bibliothèque).
bool jsonField(const char* msg, const char* key, char* out, size_t outSize) {
  char pattern[24];
  snprintf(pattern, sizeof(pattern), "\"%s\":\"", key);
  const char* p = strstr(msg, pattern);
  if (p == NULL) return false;
  p += strlen(pattern);
  size_t i = 0;
  while (p[i] != '\0' && p[i] != '"' && i < outSize - 1) { out[i] = p[i]; i++; }
  out[i] = '\0';
  return p[i] == '"';   // faux si la valeur est tronquée
}

// Ordre de mise à jour : {"url":"https://mqtt.romain-gore.fr/ota/frigo-1.1.0.ota","version":"1.1.0"}
void handleOtaOrder(const char* msg) {
  char url[sizeof(otaUrl)];
  char version[16] = "";
  if (!jsonField(msg, "url", url, sizeof(url))) { Serial.println("OTA refusée : URL absente ou trop longue"); publishInfo("refusee_url"); return; }
  jsonField(msg, "version", version, sizeof(version));
  // 1. Source autorisée uniquement : notre serveur, en HTTPS.
  size_t n = strlen(url);
  if (strncmp(url, OTA_URL_PREFIX, strlen(OTA_URL_PREFIX)) != 0 || n < 4 || strcmp(url + n - 4, ".ota") != 0) {
    Serial.print("OTA refusée : source non autorisée "); Serial.println(url);
    publishInfo("refusee_source");
    return;
  }
  // 2. Déjà à jour : on ignore (évite une boucle si l'ordre est resté retenu sur le broker).
  if (version[0] != '\0' && strcmp(version, FW_VERSION) == 0) {
    Serial.println("OTA ignorée : déjà en version demandée");
    publishInfo("deja_a_jour");
    return;
  }
  strncpy(otaUrl, url, sizeof(otaUrl));
  otaPending = true;
}

void otaFail(const char* step, int code) {
  Serial.print("OTA échec à l'étape "); Serial.print(step); Serial.print(", code "); Serial.println(code);
  String state = String("echec_") + step;
  publishInfo(state.c_str());
}

// Télécharge (HTTPS vérifié), contrôle (CRC) puis installe. En cas de succès la carte
// redémarre sur la nouvelle version ; en cas d'échec elle continue avec l'ancienne.
// Limite : pendant le téléchargement (quelques secondes) la surveillance est suspendue.
void runOta() {
  otaPending = false;
  Serial.print("OTA : téléchargement de "); Serial.println(otaUrl);
  setBuzzer(false);
  publishInfo("telechargement");

  int ret = ota.begin("/update.bin");
  if (ret != OTAUpdate::OTA_ERROR_NONE) { otaFail("begin", ret); return; }
  ret = ota.setCACert(OTA_ROOT_CA);
  if (ret != OTAUpdate::OTA_ERROR_NONE) { otaFail("certificat", ret); return; }
  int size = ota.startDownload(otaUrl, "/update.bin");
  if (size <= 0) { otaFail("telechargement", size); return; }
  int progress = 0;
  while ((progress = ota.downloadProgress()) >= 0 && progress < size) {
    mqtt.loop();   // garde la connexion MQTT vivante pendant le téléchargement
    delay(100);
  }
  if (progress < 0) { otaFail("telechargement", progress); return; }
  Serial.print("OTA : "); Serial.print(size); Serial.println(" octets reçus, vérification...");
  ret = ota.verify();   // contrôle de l'en-tête et du CRC32 du fichier .ota
  if (ret != OTAUpdate::OTA_ERROR_NONE) { otaFail("verification", ret); return; }
  publishInfo("installation");
  mqtt.loop();
  delay(300);
  ret = ota.update("/update.bin");   // en cas de succès : la carte redémarre ici
  otaFail("installation", ret);
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  // PubSubClient réutilise son buffer interne pour publier : on copie le message AVANT de publier.
  char msg[128];
  unsigned int n = min(length, (unsigned int)(sizeof(msg) - 1));
  memcpy(msg, payload, n);
  msg[n] = '\0';

  bool isPing = strstr(msg, "\"ping\"") != NULL;
  if (!isPing) {   // pas de log pour les pings : 40 lignes par test, et ça ajouterait du délai
    Serial.print("<- ");
    Serial.print(topic);
    Serial.print(" ");
    Serial.println(msg);
  }

  if (strcmp(topic, TOPIC_OTA) == 0) {
    handleOtaOrder(msg);
    return;
  }
  if (strcmp(topic, TOPIC_CMD) != 0) return;

  // Mesure de latence : {"action":"ping","id":"..."} -> on renvoie aussitôt {"action":"pong","id":"..."}.
  // L'app chronomètre l'aller-retour avec sa propre horloge (pas besoin de synchroniser les horloges).
  if (isPing) {
    char id[32] = "";
    const char* p = strstr(msg, "\"id\":\"");
    if (p != NULL) {
      p += 6;
      unsigned int i = 0;
      while (p[i] != '\0' && p[i] != '"' && i < sizeof(id) - 1) { id[i] = p[i]; i++; }
      id[i] = '\0';
    }
    String r = "{\"action\":\"pong\",\"id\":\"";
    r += id;
    r += "\"}";
    mqtt.publish(TOPIC_ALERT_ACK, r.c_str(), false);
    return;
  }

  if (strstr(msg, "\"ack_alarm\"") != NULL) {
    bool applied = tempAlarm || doorAlarm;   // rien à acquitter si aucune alarme en cours
    // On republie chaque alerte nouvellement acquittée avec muted:true (même raison, même heure).
    if (tempAlarm && !tempMuted) {
      tempMuted = true;
      publishAlert(TOPIC_ALERT_TEMP, true, tempReason, true, tempAlertTs);
    }
    if (doorAlarm && !doorMuted) {
      doorMuted = true;
      publishAlert(TOPIC_ALERT_DOOR, true, doorReason, true, doorAlertTs);
    }
    Serial.println(applied ? "   acquittement : buzzer coupé (l'alarme reste affichée)"
                           : "   acquittement ignoré : aucune alarme en cours");
    String p = "{\"action\":\"ack_alarm\",\"applied\":";
    p += applied ? "true" : "false";
    p += ",\"ts\":";
    p += String(nowEpoch());
    p += "}";
    publishMsg(TOPIC_ALERT_ACK, p, false);
  } else {
    Serial.println("   commande inconnue : ignorée");
  }
}

void tryConnectMqtt() {
  if (mqtt.connected() || WiFi.status() != WL_CONNECTED) return;
  if (lastMqttAttempt != 0 && millis() - lastMqttAttempt < mqttRetryDelay) return;
  lastMqttAttempt = millis();

  String clientId = "uno-frigo1-" + String(random(0xffff), HEX);
  Serial.print("Connexion MQTT...");
  // LWT : si la carte disparaît, le broker publie "offline" à sa place
  if (mqtt.connect(clientId.c_str(), MQTT_USER, SECRET_MQTT_PASS, TOPIC_STATUS, 1, true, "offline")) {
    Serial.println(" OK");
    mqttRetryDelay = MQTT_RETRY_MIN_MS;   // connexion rétablie : prochain échec, on repart à 5 s
    mqtt.publish(TOPIC_STATUS, "online", true);
    // Session "propre" (clean session) : le broker oublie nos abonnements à chaque déconnexion,
    // il faut donc se réabonner à CHAQUE connexion. QoS 1 : une commande ne doit pas se perdre.
    mqtt.subscribe(TOPIC_CMD, 1);
    mqtt.subscribe(TOPIC_OTA, 1);
    publishInfo("pret");
    publishDoor();
    // Resynchronise les alertes retenues sur l'état RÉEL de la carte : après un redémarrage
    // pendant une alarme, le broker garderait sinon un "active:true" périmé.
    if (tempAlarm) publishAlert(TOPIC_ALERT_TEMP, true, tempReason, tempMuted, tempAlertTs);
    else           publishAlert(TOPIC_ALERT_TEMP, false, "back_in_range", false, nowEpoch());
    if (doorAlarm) publishAlert(TOPIC_ALERT_DOOR, true, doorReason, doorMuted, doorAlertTs);
    else           publishAlert(TOPIC_ALERT_DOOR, false, "door_closed", false, nowEpoch());
  } else {
    Serial.print(" échec, code ");
    Serial.print(mqtt.state());
    mqttRetryDelay = min(mqttRetryDelay * 2, MQTT_RETRY_MAX_MS);   // 5 -> 10 -> 20 -> 40 -> 60 s
    Serial.print(" (nouvel essai dans ");
    Serial.print(mqttRetryDelay / 1000);
    Serial.println(" s)");
  }
}

void handleDoor() {
  bool open = (digitalRead(PIN_DOOR) == HIGH);
  if (open != doorOpen && millis() - lastDoorChange > 50) {   // anti-rebond
    lastDoorChange = millis();
    doorOpen = open;
    doorOpenSince = millis();
    publishDoor();
    if (!open && doorAlarm) {
      doorAlarm = false;
      doorMuted = false;
      publishAlert(TOPIC_ALERT_DOOR, false, "door_closed", false, nowEpoch());
    }
  }
  if (doorOpen && !doorAlarm && millis() - doorOpenSince > DOOR_ALERT_DELAY_MS) {
    doorAlarm = true;
    doorReason = "door_open_too_long";
    doorAlertTs = nowEpoch();
    publishAlert(TOPIC_ALERT_DOOR, true, doorReason, false, doorAlertTs);
  }
}

// ---------- Filtre de vraisemblance ----------
// La somme de contrôle du DHT11 est une simple addition : une trame presque vide
// (ex. 0,0,0,4,4) passe pour valide et donne 0,4 °C. Or l'air d'un frigo ne peut pas
// varier de plus de MAX_JUMP_C entre deux mesures (5 s). Une mesure qui saute plus
// que ça est mise de côté ; si la suivante la confirme, c'est un vrai changement.
// Au démarrage, il n'y a pas de référence : la 1re mesure doit être confirmée par la 2e.
const float MAX_JUMP_C = 5.0;
float candidateTemp = NAN;   // mesure suspecte en attente de confirmation
bool tempTrusted = false;    // une mesure a déjà été validée depuis le démarrage

bool isPlausible(float t) {
  if (tempTrusted && fabs(t - lastTemp) <= MAX_JUMP_C) {
    candidateTemp = NAN;
    return true;
  }
  if (!isnan(candidateTemp) && fabs(t - candidateTemp) <= MAX_JUMP_C) {
    candidateTemp = NAN;      // deux mesures cohérentes d'affilée : on l'accepte
    tempTrusted = true;
    return true;
  }
  candidateTemp = t;
  Serial.print("Mesure mise de côté en attente de confirmation : ");
  Serial.print(t, 1);
  Serial.println(" °C");
  return false;
}

void handleMeasure() {
  if (lastMeasure != 0 && millis() - lastMeasure < MEASURE_PERIOD_MS) return;
  lastMeasure = millis();

  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("Lecture du capteur ratée (vérifiez le câblage du DHT11)");
    return;
  }
  if (!isPlausible(t)) return;   // lecture aberrante (trame du DHT11 corrompue) : ignorée
  lastTemp = t;

  // Hors ligne (ou file pas encore vidée, pour garder l'ordre chronologique) : on met en file.
  if (!mqtt.connected() || queueCount > 0) {
    enqueueMeasure(t, h, nowEpoch());
    Serial.print("(hors ligne, mis en file ");
    Serial.print(queueCount);
    Serial.print("/");
    Serial.print(QUEUE_SIZE);
    Serial.print(") temp=");
    Serial.println(t, 1);
  } else {
    String p = "{\"temp\":" + String(t, 1) + ",\"hum\":" + String(h, 1) +
               ",\"ts\":" + String(nowEpoch()) + "}";
    publishMsg(TOPIC_TEMP, p, false);
  }

  bool inRange = (t >= TEMP_MIN && t <= TEMP_MAX);
  if (inRange) {
    tempOutSince = 0;
    if (tempAlarm) {
      tempAlarm = false;
      tempMuted = false;
      publishAlert(TOPIC_ALERT_TEMP, false, "back_in_range", false, nowEpoch());
    }
  } else {
    if (tempOutSince == 0) tempOutSince = millis();
    if (!tempAlarm && millis() - tempOutSince > TEMP_ALERT_DELAY_MS) {
      tempAlarm = true;
      tempReason = t > TEMP_MAX ? "too_hot" : "too_cold";
      tempAlertTs = nowEpoch();
      publishAlert(TOPIC_ALERT_TEMP, true, tempReason, false, tempAlertTs);
    }
  }
}

void setBuzzer(bool on) {
  if (on == buzzerOn) return;
  buzzerOn = on;
  if (on) tone(PIN_BUZZER, 2000);
  else noTone(PIN_BUZZER);
}

void showText(const String& text) {
  matrix.clear();
  matrix.beginDraw();
  matrix.stroke(0xFFFFFFFF);
  matrix.textFont(Font_4x6);
  matrix.beginText(text.length() >= 3 ? 0 : 2, 1, 0xFFFFFF);
  matrix.print(text);
  matrix.endText();
  matrix.endDraw();
}

// Grille : température en temps normal, température qui clignote en pré-alerte,
// "!" qui clignote vite + bips en alarme
void handleOutputs() {
  bool alarm = tempAlarm || doorAlarm;
  bool pending = (tempOutSince != 0 && !tempAlarm) || (doorOpen && !doorAlarm);
  String tempText = isnan(lastTemp) ? String("--") : String((int)round(lastTemp));

  String key;
  if (alarm) {
    bool on = (millis() / 250) % 2 == 0;
    key = on ? "!" : "off";
    // Le buzzer ne sonne que pour une alarme non acquittée ; la grille, elle, clignote toujours.
    bool audible = (tempAlarm && !tempMuted) || (doorAlarm && !doorMuted);
    setBuzzer(audible && (millis() / 500) % 2 == 0);
  } else if (pending) {
    bool on = (millis() / 500) % 2 == 0;
    key = on ? tempText : "off";
    setBuzzer(false);
  } else {
    key = tempText;
    setBuzzer(false);
  }

  if (key == lastFrameKey) return;     // rien n'a changé : on ne redessine pas
  lastFrameKey = key;
  if (key == "!") matrix.renderBitmap(FRAME_ALERT, 8, 12);
  else if (key == "off") matrix.clear();
  else showText(key);
}

void setup() {
  Serial.begin(115200);
  unsigned long start = millis();
  while (!Serial && millis() - start < 3000) {}   // laisse le temps d'ouvrir le moniteur série

  matrix.begin();
  showText("--");
  pinMode(PIN_DOOR, INPUT_PULLUP);
  dht.begin();
  randomSeed(analogRead(A0));

  doorOpen = (digitalRead(PIN_DOOR) == HIGH);
  doorOpenSince = millis();

  Serial.print("Firmware du module Wi-Fi : ");
  Serial.println(WiFi.firmwareVersion());

  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  tryConnectWifi();
}

void loop() {
  tryConnectWifi();
  if (WiFi.status() == WL_CONNECTED) timeClient.update();   // resynchronise l'heure toutes les 60 s
  tryConnectMqtt();
  mqtt.loop();
  flushQueue();
  if (otaPending) runOta();
  handleDoor();
  handleMeasure();
  handleOutputs();
}