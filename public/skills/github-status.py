# SPDX-License-Identifier: GPL-3.0-or-later
"""Read-only stdio MCP tool. Run with python3 github-status.py /path/to/music."""
import json
import sys
from pathlib import Path

TOOL = {
    'name': 'github_status',
    'description': 'Last GitHub status seen by 128.computer in this folder. Check snapshotAtMs for freshness. Does not verify write permission.',
    'inputSchema': {'type': 'object', 'properties': {}, 'additionalProperties': False},
    'annotations': {'readOnlyHint': True, 'openWorldHint': False},
}


def status(folder):
    file = folder / '.128' / 'studio.json'
    if file.parent.is_symlink() or file.is_symlink() or not file.is_file():
        raise ValueError()
    with file.open('rb') as f:
        snapshot = json.loads(f.read(2_000_000))
    info = snapshot['capabilities']['github']
    # The studio file may be edited by other tools. Never relay arbitrary fields.
    if (snapshot['app'] != '128.computer' or type(snapshot['at']) is not int
            or info['session'] not in ('guest', 'active', 'remembered', 'signed-out')
            or info['saveMode'] not in ('commit', 'page', 'unavailable')):
        raise ValueError()
    return {**{k: info[k] is True for k in ('enabled', 'connected', 'linked', 'hasTarget')},
            'session': info['session'], 'saveMode': info['saveMode'], 'snapshotAtMs': snapshot['at']}


def handle(req, folder):
    method, params = req.get('method'), req.get('params', {})
    if not isinstance(params, dict):
        return {'error': {'code': -32602, 'message': 'Expected an object'}}
    if method == 'initialize':
        version = params.get('protocolVersion')
        if version not in ('2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'):
            version = '2025-11-25'
        return {'result': {'protocolVersion': version, 'capabilities': {'tools': {}},
                           'serverInfo': {'name': '128-github-status', 'version': '1.0.0'}}}
    if method == 'ping':
        return {'result': {}}
    if method == 'tools/list':
        return {'result': {'tools': [TOOL]}}
    if method == 'tools/call':
        if params.get('name') != TOOL['name'] or params.get('arguments', {}) != {}:
            return {'error': {'code': -32602, 'message': 'Expected github_status with no arguments'}}
        try:
            text = json.dumps(status(folder))
        except (OSError, KeyError, ValueError, TypeError, RecursionError):
            return {'result': {'isError': True, 'content': [{'type': 'text', 'text':
                    'Status unavailable. Open this folder in a current 128.computer tab and try again.'}]}}
        return {'result': {'content': [{'type': 'text', 'text': text}]}}
    return {'error': {'code': -32601, 'message': 'Unknown method'}}


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    folder = Path(sys.argv[1]).resolve()
    for line in sys.stdin:
        try:
            req = json.loads(line)
        except (ValueError, RecursionError):
            print(json.dumps({'jsonrpc': '2.0', 'id': None, 'error': {'code': -32700, 'message': 'Invalid JSON'}}), flush=True)
            continue
        if isinstance(req, dict) and 'id' in req:
            print(json.dumps({'jsonrpc': '2.0', 'id': req['id'], **handle(req, folder)}), flush=True)
