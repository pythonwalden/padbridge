"""Windows paired RFCOMM and optional wireless ADB transports. No IP listener."""
import ctypes as c
import http.client
import json
import os
from pathlib import Path
import socket
import struct
import subprocess
import sys
import threading
import time
import uuid
from urllib.parse import urlsplit

SERVICE = 'ea213827-ae26-489b-91a4-df3c720874f9'
U32 = c.c_uint32
PTR = c.c_void_p


class Address(c.Structure):
    _fields_ = [('addr', PTR), ('size', c.c_int)]


class CSAddr(c.Structure):
    _fields_ = [('local', Address), ('remote', Address), ('kind', c.c_int), ('proto', c.c_int)]


class Query(c.Structure):
    _fields_ = [('size', U32), ('name', c.c_wchar_p), ('guid', PTR),
                ('version', PTR), ('comment', PTR), ('ns', U32), ('provider', PTR),
                ('context', PTR), ('count', U32), ('protocols', PTR), ('query', PTR),
                ('addresses', U32), ('info', PTR), ('flags', U32), ('blob', PTR)]


def advertise(listener, channel):
    # SOCKADDR_BTH is packed on Windows. SDP resolves the UUID to this channel.
    address = int(listener.getsockname()[0].replace(':', ''), 16)
    local = c.create_string_buffer(struct.pack('<HQ16sI', 32, address, bytes(16), channel))
    info = CSAddr(Address(c.addressof(local), 30), Address(), 1, 3)
    guid = c.create_string_buffer(uuid.UUID(SERVICE).bytes_le)
    q = Query(c.sizeof(Query), 'PadBridge', c.addressof(guid), ns=16,
              addresses=1, info=c.addressof(info))
    ws = c.windll.ws2_32
    if ws.WSASetServiceW(c.byref(q), 0, 0):
        raise OSError(ws.WSAGetLastError(), 'SDP register')
    return q, local, info, guid


def receive(conn, n):
    data = bytearray()
    while len(data) < n:
        block = conn.recv(n-len(data))
        if not block:
            raise EOFError
        data.extend(block)
    return data


def session(conn, port, path):
    conn.settimeout(90)
    local = http.client.HTTPConnection('127.0.0.1', port, timeout=36)
    try:
        while True:
            n, = struct.unpack('!I', receive(conn, 4))
            if not 29 <= n <= 410000:
                return
            conn.settimeout(20)
            wire = receive(conn, n)
            local.request('POST', path, body=wire, headers={'Connection':'close'})
            r = local.getresponse()
            if r.status != 200:
                return
            data = r.read(12582913)
            if len(data) > 12582912:
                return
            conn.sendall(struct.pack('!I', len(data)) + data)
            conn.settimeout(90)
    finally:
        local.close()


def lan(base, port, serial):
    adb = str(base/'platform-tools'/'adb.exe')
    def run(*args):
        return subprocess.check_output([adb, *args], timeout=6, creationflags=0x08000000,
                                       stderr=subprocess.DEVNULL, text=True)
    while True:
        try:
            for row in run('devices').splitlines()[1:]:
                fields = row.split()
                if len(fields) != 2 or fields[1] != 'device':
                    continue
                target = fields[0]
                if ':' not in target and '._adb-tls-connect.' not in target:
                    continue
                args = ['-s', target]
                if run(*args, 'shell', 'getprop', 'ro.serialno').strip() != serial:
                    continue
                source = 'tcp:'+str(port+1)
                if source not in run(*args, 'reverse', '--list').split():
                    run(*args, 'reverse', '--no-rebind', source, 'tcp:'+str(port))
                break
        except (OSError, subprocess.SubprocessError):
            pass
        time.sleep(25)


def main(base, port):
    config = json.loads((base/'near.json').read_text(encoding='utf-8-sig'))
    path = urlsplit(json.loads((base/'relay.json').read_text(encoding='utf-8-sig'))['endpoint']).path
    peer = config['tablet'].upper()
    lock = c.windll.kernel32.CreateMutexW(None, False, 'Local\\PadBridgeNearby'+str(port))
    if not lock or c.windll.kernel32.GetLastError() == 183:
        return
    if config.get('lan') and (base/'paired-serial').exists():
        serial = (base/'paired-serial').read_text().strip()
        if serial:
            threading.Thread(target=lan, args=(base, port, serial), daemon=True).start()
    while True:
        try:
            with socket.socket(socket.AF_BLUETOOTH, socket.SOCK_STREAM, socket.BTPROTO_RFCOMM) as server:
                server.setsockopt(3, -2147483647, 1)  # SO_BTH_AUTHENTICATE
                server.setsockopt(3, 2, 1)  # SO_BTH_ENCRYPT
                for channel in range(19, 30):
                    try:
                        server.bind(('00:00:00:00:00:00', channel))
                        break
                    except OSError:
                        if channel == 29:
                            raise
                server.listen(2)
                keep = advertise(server, channel)
                if sys.stdout: print('ready', channel, flush=True)
                while True:
                    conn, addr = server.accept()
                    with conn:
                        if addr[0].upper() != peer:
                            continue
                        try:
                            session(conn, port, path)
                        except (EOFError, OSError, http.client.HTTPException) as e:
                            pass
        except OSError as e:
            if sys.stdout: print('unavailable', e.errno, flush=True)
            time.sleep(20)


if __name__ == '__main__':
    main(Path(sys.argv[1]), int(sys.argv[2]))
