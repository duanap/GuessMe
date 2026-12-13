"""Verify the preparation kit files. Not a game implementation test."""
from pathlib import Path
import json
from PIL import Image
R=Path(__file__).resolve().parents[1]
data=json.loads((R/'data/animals.json').read_text(encoding='utf-8'))['cards']
man=json.loads((R/'data/asset-manifest.json').read_text(encoding='utf-8'))
assert len(data)==len(man)==48
assert len({r['id'] for r in data})==len({r['name'] for r in data})==48
assert {r['id'] for r in data}=={r['id'] for r in man}
assert sum(r['status']=='generated' for r in man)==24
assert sum(r['status']=='vector-fallback' for r in man)==24
for r in data:
    p=R/r['image'].lstrip('/')
    assert p.name==r['id']+'.webp'
    with Image.open(p) as i:
        assert i.size==(256,256) and i.format=='WEBP' and i.mode=='RGBA',p
        a=i.getchannel('A'); assert a.getextrema()[0]==0 and a.getextrema()[1]>200 and a.getbbox(),p
for p in (R/'assets/avatars').glob('*.webp'):
    with Image.open(p) as i: assert i.size==(256,256) and i.mode=='RGBA'
assert len(list((R/'assets/avatars').glob('*.webp')))==8
assert len(list((R/'assets/ui').glob('*.svg')))==8
assert len(list((R/'assets/audio').glob('*.mp3')))==6
assert len(list((R/'docs').glob('[0-9][0-9]-*.md')))==10
for name in ['logo.png','logo.webp','icon.png','favicon.ico']:
    with Image.open(R/'assets/logo'/name) as im: im.verify()
for name in ['desktop/home.png','desktop/lobby.png','desktop/game-4p.png','mobile/game-8p-landscape.png','animal-assets-preview.png','avatar-assets-preview.png']:
    with Image.open(R/'references'/name) as im: im.verify()
for path in (file for folder in ['assets','data','references','docs'] for file in (R/folder).rglob('*')):
    if path.is_file(): assert path.stat().st_size>0,path
f=json.loads((R/'tests/rule-cases.json').read_text(encoding='utf-8'))
for v in f['score']: assert v['expected']==(100+20*(6-v['turn']) if v['correct'] else 0)
for v in f['votes']:
    y,n=v['votes'].count('YES'),v['votes'].count('NO'); assert v['expected']==('YES' if y>n else 'NO' if n>y else 'UNSURE')
print('PASS: 48 unique transparent WebP cards (24 generated + 24 vector), 8 avatars, 8 SVG icons, 6 MP3s, 4 logo files, 4 UI references, 2 previews, 10 specs; score/vote vectors validated. No game code tests run.')

