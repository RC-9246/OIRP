#!/usr/bin/env python3
"""Compare OIRP.exe's Windows icon resources to an approved ICO, without launching it."""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import sys
import zipfile
import zlib

SIZES = (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)
OLD_PNG = "999506573677ff90c3903627dab875a7cd8017eb55ff00271bbb8fdeef8cc89b"
LIMIT = 16 * 1024 * 1024  # The .NET app host is separate from the runtime DLLs.
EXE_NAMES = {"oirp.exe", "oirp/oirp.exe"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read_file(path):
    require(path.is_file() and path.stat().st_size <= LIMIT, f"Missing or oversized input: {path}")
    return path.read_bytes()


def read_host(path):
    if path.is_dir():
        choices = [p for p in (path / "OIRP.exe", path / "OIRP" / "OIRP.exe") if p.is_file()]
        require(len(choices) == 1, "Expected exactly one OIRP.exe in the extracted folder")
        return read_file(choices[0])
    if path.suffix.lower() != ".zip":
        return read_file(path)
    with zipfile.ZipFile(path) as kit:
        choices = [m for m in kit.infolist() if m.filename.replace("\\", "/").lower() in EXE_NAMES]
        require(len(choices) == 1, "Expected exactly one OIRP.exe in the kit")
        host = choices[0]
        require(host.file_size <= LIMIT and not host.flag_bits & 1, "Oversized or encrypted app host")
        return kit.read(host)  # No archive entries are extracted.


def unpack(fmt, data, at):
    return struct.unpack_from("<" + fmt, data, at)


def png(data, size):
    """Require genuine non-interlaced RGBA8 data, not just a PNG-looking header."""
    require(data.startswith(b"\x89PNG\r\n\x1a\n"), f"{size}px frame is not PNG")
    pos, compressed = 8, bytearray()
    while pos < len(data):
        length, kind = struct.unpack_from(">I4s", data, pos)
        end = pos + 8 + length
        require(end + 4 <= len(data), "Truncated PNG chunk")
        payload = data[pos + 8:end]
        require(zlib.crc32(kind + payload) == struct.unpack_from(">I", data, end)[0],
                f"{size}px PNG CRC mismatch")
        if pos == 8 or kind == b"IHDR":
            require(pos == 8 and kind == b"IHDR" and
                    payload == struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0),
                    f"{size}px frame is not the expected square RGBA8 image")
        if kind == b"IDAT":
            compressed.extend(payload)
        if kind == b"IEND":
            require(not length and end + 4 == len(data), "Invalid PNG ending")
            break
        pos = end + 4
    else:
        raise ValueError("Missing PNG ending")
    stride = 1 + 4 * size
    decoder = zlib.decompressobj()
    pixels = decoder.decompress(compressed, stride * size + 1)
    require(decoder.eof and not decoder.unused_data and len(pixels) == stride * size
            and all(f <= 4 for f in pixels[::stride]), f"{size}px PNG scanlines are invalid")


def frames(directory, resources=None):
    """ICO entries contain file offsets. RT_GROUP_ICON entries contain RT_ICON IDs."""
    reserved, kind, count = unpack("HHH", directory, 0)
    require((reserved, kind) == (0, 1) and 0 < count <= 256, "Invalid icon directory")
    step = 16 if resources is None else 14
    start = 6 + count * step
    result, used = {}, set()
    for i in range(count):
        at = 6 + i * step
        width, height, colors, zero, planes, bits, length = unpack("BBBBHHI", directory, at)
        size = width or 256
        require(width == height and not colors and not zero and planes in (0, 1) and bits == 32,
                f"Invalid {size}px icon metadata")
        require(size not in result, f"Duplicate {size}px icon")
        if resources is None:
            offset, = unpack("I", directory, at + 12)
            require(offset >= start, "ICO data overlaps the directory")
            image = directory[offset:offset + length]
        else:
            key, = unpack("H", directory, at + 12)
            require(key in resources and key not in used, f"Missing or reused RT_ICON #{key}")
            used.add(key)
            image = resources[key]
        require(length == len(image), f"{size}px icon byte count differs")
        png(image, size)
        result[size] = image
    if resources is not None:
        require(len(directory) == start and used == set(resources), "Unreferenced Windows icon resources")
    return result


def pe_icons(data):
    """Follow the PE32+ resource tree by RVA, type, ID and language."""
    require(data[:2] == b"MZ", "Expected a Windows executable")
    header, = unpack("I", data, 60)
    require(data[header:header+4] == b"PE\0\0", "Missing PE header")
    machine, count, optional = unpack("HH12xH", data, header + 4)
    base = header + 24
    require(machine == 0x8664 and 0 < count <= 96 and optional >= 136
            and unpack("H", data, base)[0] == 0x20B, "Expected the Windows x64 app host")
    require(unpack("I", data, base + 108)[0] >= 3, "Missing resource data directory")
    rva, length = unpack("II", data, base + 128)
    sections = [unpack("III", data, base + optional + 40*i + 12) for i in range(count)]

    def block(address, n):
        for va, total, offset in sections:
            if va <= address and address + n <= va + total:
                begin = offset + address - va
                require(begin + n <= len(data), "Truncated PE resource")
                return data[begin:begin+n]
        raise ValueError("Resource address is outside the section data")

    root = block(rva, length)
    flag = 1 << 31

    def table(pointer):
        require(pointer & flag, "Missing resource directory")
        off = pointer & ~flag
        named, ids = unpack("HH", root, off + 12)
        require(named == 0 and ids <= 1024, "Unexpected named or oversized resource directory")
        entries = dict(unpack("II", root, off + 16 + i*8) for i in range(ids))
        require(len(entries) == ids, "Duplicate resource entry")
        return entries

    types = table(flag)

    def leaves(kind):
        require(kind in types, f"Missing resource type {kind}")
        for key, languages in table(types[kind]).items():
            for lang, entry in table(languages).items():
                require(not entry & flag, "Unexpected resource tree depth")
                address, n = unpack("II", root, entry)
                require(rva <= address and address + n <= rva + length, "Resource outside PE directory")
                yield key, lang, block(address, n)

    groups = list(leaves(14))
    require(len(groups) == 1, "Expected a single default RT_GROUP_ICON")
    group, lang, directory = groups[0]
    icons = {}
    for key, version, image in leaves(3):
        require(version == lang and key not in icons, "Inconsistent RT_ICON languages or IDs")
        icons[key] = image
    return group, lang, frames(directory, icons)


def verify(target, reference, previous=None):
    binary = read_host(target)
    group, language, actual = pe_icons(binary)
    sizes = sorted(actual)
    if 256 in actual and sha(actual[256]) == OLD_PNG:
        raise ValueError(f"Legacy OIRP 256px artwork detected in OIRP.exe. Embedded sizes: {sizes}")
    require(sizes == list(SIZES), f"Unexpected embedded sizes: {sizes}. Expected {list(SIZES)}")
    source = read_file(reference)
    expected = frames(source)
    require(sorted(expected) == list(SIZES), f"Unexpected reference ICO sizes: {sorted(expected)}")
    mismatches = [n for n in SIZES if actual[n] != expected[n]]
    require(not mismatches, f"Embedded PNG bytes differ from the approved ICO at sizes {mismatches}")
    if previous is not None:
        old = (frames(read_file(previous)) if previous.suffix.lower() == ".ico"
               else pe_icons(read_host(previous))[2])
        require(old != actual, "The icon set is identical to the previous version")
    return {"exe_sha256": sha(binary), "ico_sha256": sha(source),
            "icon_group": group, "language": language,
            "png_sha256": {n: sha(actual[n]) for n in SIZES}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path, help="Published ZIP, extracted directory or OIRP.exe")
    parser.add_argument("--ico", type=Path, default=Path("windows/OIRP.ico"), help="Reviewed ICO")
    parser.add_argument("--previous", type=Path, help="Previous ZIP, directory, EXE or ICO")
    args = parser.parse_args()
    try:
        print(json.dumps(verify(args.target, args.ico, args.previous), indent=2))
    except (ValueError, OSError, struct.error, zipfile.BadZipFile, zlib.error, RuntimeError) as error:
        print(f"Windows icon verification failed. {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
