# SPDX-License-Identifier: AGPL-3.0-or-later
"""Run from the repository root after editing public skills or screenshots."""
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_STORED

root = Path('public')
names = 'producer reference samples arrangement mix mastering listen'.split()
example = (root / 'SKILL.md').read_text().split('```js\n')[1].split('```')[0]
(root / 'skills/first-light.js').write_text(example)
files = ['SKILL.md', 'AGENTS.md', 'skills/README.md', 'skills/first-light.js']
for name in names:
    for file in ['SKILL.md', 'agents/openai.yaml']:
        files.append(f'skills/strudel-{name}/{file}')
files += [
    'skills/github-extension/manifest.json', 'skills/github-extension/status.html', 'skills/github-extension/status.js',
    'skills/strudel-producer/references/memory.md',
    'skills/strudel-reference/references/studies.md',
    'skills/strudel-mix/scripts/study.py',
    'skills/strudel-listen/scripts/hear.py',
    'skills/strudel-arrangement/scripts/score.cjs',
]
files += [f'guide/{name}.png' for name in 'visual code mix mastering plugins sounds setup folder agent bring share stage phone connector create approval paired'.split()]
(root / 'producer.txt').write_bytes((root / 'SKILL.md').read_bytes())
bundle = root / '128-skills.zip'
hashes = {}
with ZipFile(bundle, 'w') as archive:
    for name in sorted(files):
        path = root / name
        assert not path.is_symlink()
        data = path.read_bytes()
        hashes[name] = hashlib.sha256(data).hexdigest()
        info = ZipInfo(name)
        info.external_attr = 0o100644 << 16
        archive.writestr(info, data, compress_type=ZIP_STORED)
hashes[bundle.name] = hashlib.sha256(bundle.read_bytes()).hexdigest()
(root / 'skills/manifest.json').write_text(json.dumps({'version': 1, 'sha256': hashes}, indent=2) + '\n')
