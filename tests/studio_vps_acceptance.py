"""Check the public-origin routing, real assets, project persistence and native render."""
import argparse
import hashlib
import json
import os
import ssl
import struct
import urllib.error
import urllib.request
from urllib.parse import urlsplit

from studio_cycles_native import triangle_scene


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--origin', required=True)
    parser.add_argument('--ca')
    parser.add_argument('--address', help='Connect to a local backend during a routing test')
    parser.add_argument('--after-restart', action='store_true')
    args = parser.parse_args()
    ssl_context = ssl.create_default_context(cafile=args.ca)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}),
                                         urllib.request.HTTPSHandler(context=ssl_context))
    address = args.address or args.origin

    def request(path, data=None, token=None, code=200, origin=args.origin, method=None):
        hdrs = {'Host': urlsplit(args.origin).netloc}
        if token:
            hdrs['Authorization'] = 'Bearer ' + token
        if data is not None:
            hdrs['Origin'] = origin
            if isinstance(data, bytes):
                hdrs['Content-Type'] = 'model/gltf-binary'
            else:
                hdrs['Content-Type'] = 'application/json'
                data = json.dumps(data).encode()
        req = urllib.request.Request(address + path, data=data, headers=hdrs, method=method)
        try:
            with opener.open(req, timeout=90) as res:
                assert res.status == code, (path, res.status, code)
                return res.read(), res.headers
        except urllib.error.HTTPError as exc:
            assert exc.code == code, (path, exc.code, code, exc.read(500))
            return exc.read(), exc.headers

    health = json.loads(request('/api/health')[0])
    assert health['ok'] and health['renderer'] and health['mode'] == 'web'
    if os.environ.get('GITHUB_SHA'):
        assert health['release'] == os.environ['GITHUB_SHA'], health

    password = os.environ['BUDEKA_TEST_PASSWORD']
    login = {'username': 'vps_acceptance', 'password': password}
    project_path = '/api/projects/vps_acceptance_project'
    if args.after_restart:
        token = json.loads(request('/api/login', login)[0])['token']
        project = json.loads(request(project_path, token=token)[0])
        assert project['revision'] == 1 and project['data']['meta']['name'] == 'VPS kabul'
        print('PASS: project reopened from the persistent SQLite volume after restart')
        return

    assert b'BUDEKA Studio' in request('/')[0]
    assert b'BudekaProVendor' in request('/vendor/three-bundle.js')[0]
    request('/src/ui/studio-shell.js', method='HEAD')
    request('/backend/server.py', code=404)
    request('/.git/config', code=404)
    request('/package.json', method='HEAD', code=404)
    rows = json.loads(request('/api/assets/catalog')[0])['rows']
    assert len(rows) == 505 and all(row['installed'] for row in rows)
    item = next(row for row in rows if row['id'] == 'armchair_01')
    glb, headers = request('/api/assets/model/' + item['hash'])
    assert headers.get_content_type() == 'model/gltf-binary'
    assert glb.startswith(b'glTF') and hashlib.sha256(glb).hexdigest() == item['hash']
    status = json.loads(request('/api/render/status')[0])
    assert status == {'cycles': True, 'loginRequired': True}

    render_url = '/api/render/cycles?width=320&height=180&samples=8'
    scene = triangle_scene()
    request(render_url, scene, code=401)
    request('/api/assets/catalog', {'refresh': True}, code=401)
    request('/api/login', login, code=403, origin='https://other.example')
    token = json.loads(request('/api/login', login)[0])['token']
    assert json.loads(request('/api/me', token=token)[0])['name'] == login['username']
    project = {'id': 'vps_acceptance_project', 'revision': 0, 'name': 'VPS kabul',
               'data': {'walls': [], 'modules': [], 'meta': {'name': 'VPS kabul'}}}
    assert json.loads(request('/api/projects', project, token=token)[0])['revision'] == 1
    request(project_path, code=401)
    assert json.loads(request(project_path, token=token)[0])['data'] == project['data']
    png, headers = request(render_url, scene, token=token)
    assert headers.get_content_type() == 'image/png' and png.startswith(b'\x89PNG\r\n\x1a\n')
    assert struct.unpack_from('>II', png, 16) == (320, 180)
    request('/api/logout', {}, token=token)
    request(project_path, token=token, code=401)
    print('PASS: public Studio, 505 installed GLBs, authenticated archive and Cycles PNG')


if __name__ == '__main__':
    main()
