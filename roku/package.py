#!/usr/bin/env python3
"""Build a sideloadable Roku ZIP using only Python's standard library."""
import argparse
import json
from pathlib import Path
import re
import zipfile

ROOT = Path(__file__).resolve().parent
PATTERN = r'https://[a-z0-9-]+\.(?:firebaseio\.com|(?:[a-z0-9-]+\.)?firebasedatabase\.app)/rokuDisplays/[a-f0-9]{32}\.json'

def package(output: Path, feed_url: str = ''):
    if feed_url and not re.fullmatch(PATTERN, feed_url):
        raise ValueError('Use the HTTPS Firebase Roku display feed URL ending in .json.')
    output.parent.mkdir(parents=True, exist_ok=True)
    paths = [ROOT / 'manifest', ROOT / 'sample-display.json']
    for directory in ['source', 'components']:
        paths.extend(sorted((ROOT / directory).rglob('*')))
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
        for path in paths:
            if path.is_file():
                archive.write(path, path.relative_to(ROOT).as_posix())
        archive.writestr('config.json', json.dumps({'feedUrl': feed_url}))
    with zipfile.ZipFile(output) as archive:
        assert 'manifest' in archive.namelist(), 'Manifest must be at ZIP root.'
        assert not archive.testzip(), 'Corrupt ZIP.'
    return output

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--feed-url', default='', help='Optional feed URL preconfigured in the app.')
    parser.add_argument('--output', type=Path, default=ROOT / 'out' / 'Volleyball-Night-Roku.zip')
    args = parser.parse_args()
    print(package(args.output, args.feed_url).resolve())
