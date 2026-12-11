#!/usr/bin/env python3
"""Build a sideloadable Roku ZIP using only Python's standard library."""
import argparse
import json
from pathlib import Path
import re
import zipfile
import struct
from assets import image_assets, SIZES

ROOT = Path(__file__).resolve().parent
PATTERN = r'https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?/display/[A-Za-z0-9_-]{32,128}/frame\.jpg'

def package(output: Path, image_url: str = '', fps: int = 4):
    if image_url and not re.fullmatch(PATTERN, image_url):
        raise ValueError('Use the HTTPS cloud renderer image URL ending in /display/KEY/frame.jpg.')
    if fps < 1 or fps > 10:
        raise ValueError('FPS must be between 1 and 10.')
    output.parent.mkdir(parents=True, exist_ok=True)
    paths = [ROOT / 'manifest']
    for directory in ['source', 'components']:
        paths.extend(sorted((ROOT / directory).rglob('*')))
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
        for path in paths:
            if path.is_file():
                archive.write(path, path.relative_to(ROOT).as_posix())
        archive.writestr('config.json', json.dumps({'imageUrl': image_url, 'fps': fps, 'allowHttp': False}))
        for name, data in image_assets().items():
            archive.writestr(name, data)
    with zipfile.ZipFile(output) as archive:
        assert 'manifest' in archive.namelist(), 'Manifest must be at ZIP root.'
        assert not archive.testzip(), 'Corrupt ZIP.'
        manifest = dict(line.split('=',1) for line in archive.read('manifest').decode().splitlines() if '=' in line)
        for attribute in ['mm_icon_focus_fhd','mm_icon_focus_hd','splash_screen_hd','splash_screen_sd']:
            assert manifest[attribute][5:] in archive.namelist(), 'Missing required image: '+attribute
        for name, size in SIZES.items():
            data = archive.read('images/'+name)
            assert data.startswith(b'\x89PNG\r\n\x1a\n')
            assert struct.unpack('!2I',data[16:24]) == size, 'Incorrect image dimensions.'
    return output

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image-url', default='', help='Optional renderer image URL preconfigured in the app.')
    parser.add_argument('--fps', type=int, default=4)
    parser.add_argument('--output', type=Path, default=ROOT / 'out' / 'Volleyball-Website-Roku.zip')
    args = parser.parse_args()
    print(package(args.output, args.image_url, args.fps).resolve())
