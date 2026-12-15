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
  if (lastMqttAttempt != 0 && millis() - lastMqttAttempt < 5000) return;
  lastMqttAttempt = millis();

  String clientId = "uno-frigo1-" + String(random(0xffff), HEX);
  Serial.print("Connexion MQTT...");
  // LWT : si la carte disparaît, le broker publie "offline" à sa place
  if (mqtt.connect(clientId.c_str(), MQTT_USER, SECRET_MQTT_PASS, TOPIC_STATUS, 1, true, "offline")) {
    Serial.println(" OK");
    mqtt.publish(TOPIC_STATUS, "online", true);
    // Session "propre" (clean session) : le broker oublie nos abonnements à chaque déconnexion,
    // il faut donc se réabonner à CHAQUE connexion. QoS 1 : une commande ne doit pas se perdre.
    mqtt.subscribe(TOPIC_CMD, 1);
    publishDoor();
    // Resynchronise les alertes retenues sur l'état RÉEL de la carte : après un redémarrage
    // pendant une alarme, le broker garderait sinon un "active:true" périmé.
    if (tempAlarm) publishAlert(TOPIC_ALERT_TEMP, true, tempReason, tempMuted, tempAlertTs);
    else           publishAlert(TOPIC_ALERT_TEMP, false, "back_in_range", false, nowEpoch());
    if (doorAlarm) publishAlert(TOPIC_ALERT_DOOR, true, doorReason, doorMuted, doorAlertTs);
    else           publishAlert(TOPIC_ALERT_DOOR, false, "door_closed", false, nowEpoch());
  } else {
    Serial.print(" échec, code ");
    Serial.println(mqtt.state());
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

void handleMeasure() {
  if (lastMeasure != 0 && millis() - lastMeasure < MEASURE_PERIOD_MS) return;
  lastMeasure = millis();

  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("Lecture du capteur ratée (vérifiez le câblage du DHT11)");
    return;
  }
  lastTemp = t;

  String p = "{\"temp\":" + String(t, 1) + ",\"hum\":" + String(h, 1) +
             ",\"ts\":" + String(nowEpoch()) + "}";
  publishMsg(TOPIC_TEMP, p, false);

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
  handleDoor();
  handleMeasure();
  handleOutputs();
}