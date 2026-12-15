#!/usr/bin/env python3
"""Build an Arduino .ota file for the UNO R4 WiFi from a compiled sketch .bin.

Same format as ArduinoIoTCloud extras/tools (lzss.py + bin2ota.py), without the
third-party `crccheck` dependency (zlib.crc32 is the same CRC-32):

    [len:4 LE][crc32:4 LE][magic 0x23411002:4 LE][version:8, 0x40 = compressed][LZSS payload]

Usage: python3 tools/ota/make_ota.py sketch.bin sketch.ota
"""
import ctypes
import os
import platform
import subprocess
import sys
import tempfile
import zlib

MAGIC_UNO_R4_WIFI = 0x23411002  # USB VID 0x2341 / PID 0x1002
VERSION_FIELD = bytes([0, 0, 0, 0, 0, 0, 0, 0x40])  # 0x40 = payload is LZSS-compressed

HERE = os.path.dirname(os.path.abspath(__file__))


def load_lzss(workdir):
    """Compile lzss.c into a shared library and load it."""
    ext = "dylib" if platform.system() == "Darwin" else "so"
    lib = os.path.join(workdir, f"liblzss.{ext}")
    subprocess.run(["cc", "-O2", "-shared", "-fPIC", "-o", lib, os.path.join(HERE, "lzss.c")], check=True)
    so = ctypes.CDLL(lib)
    for fn in (so.encode_file, so.decode_file):
        fn.argtypes = [ctypes.c_char_p, ctypes.c_char_p]
    return so


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, dst = sys.argv[1], sys.argv[2]
    with tempfile.TemporaryDirectory() as tmp:
        lzss = load_lzss(tmp)
        packed = os.path.join(tmp, "packed.lzss")
        lzss.encode_file(src.encode(), packed.encode())

        # Safety net: decompress and compare before producing anything flashable.
        roundtrip = os.path.join(tmp, "roundtrip.bin")
        lzss.decode_file(packed.encode(), roundtrip.encode())
        with open(src, "rb") as a, open(roundtrip, "rb") as b:
            original, restored = a.read(), b.read()
        if original != restored:
            sys.exit("ERROR: LZSS round-trip mismatch, .ota not written")

        with open(packed, "rb") as f:
            payload = f.read()

    body = MAGIC_UNO_R4_WIFI.to_bytes(4, "little") + VERSION_FIELD + payload
    with open(dst, "wb") as out:
        out.write(len(body).to_bytes(4, "little"))
        out.write(zlib.crc32(body).to_bytes(4, "little"))
        out.write(body)

    print(f"{src}: {len(original)} bytes -> {dst}: {len(body) + 8} bytes (LZSS {len(payload) * 100 // len(original)} %), "
          f"CRC32 {zlib.crc32(body):08x}, round-trip OK")


if __name__ == "__main__":
    main()
