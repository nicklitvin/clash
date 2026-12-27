#!/usr/bin/env python3
"""Small App Store Connect API helper for the GitHub workflows.

  python3 scripts/asc.py setup    register the bundle ID and make its App Store profile (once)
  python3 scripts/asc.py status   show what is set up and the latest builds

Needs ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 and, for setup, DIST_CERT_P12 (base64) and
DIST_CERT_PASSWORD in the environment. It never creates, changes or revokes certificates:
the profile it makes uses the Apple Distribution certificate that is already in DIST_CERT_P12.
"""
import base64, json, os, sys, time, urllib.error, urllib.parse, urllib.request

import jwt  # PyJWT
from cryptography.hazmat.primitives.serialization import pkcs12

BUNDLE_ID = os.environ.get('BUNDLE_ID', 'com.nicklitvin.orbithop')
APP_NAME = os.environ.get('APP_NAME', 'Orbit Hop')
PROFILE_NAME = APP_NAME + ' App Store CI'
API = 'https://api.appstoreconnect.apple.com'


def token():
    now = int(time.time())
    return jwt.encode({'iss': os.environ['ASC_ISSUER_ID'], 'iat': now, 'exp': now + 900, 'aud': 'appstoreconnect-v1'},
                      os.environ['ASC_KEY_P8'], algorithm='ES256', headers={'kid': os.environ['ASC_KEY_ID'], 'typ': 'JWT'})


def call(method, path, body=None, params=None):
    url = API + path + ('?' + urllib.parse.urlencode(params) if params else '')
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body else None,
                                 headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors='replace')
        sys.exit(f'::error::App Store Connect said {e.code} for {method} {path}: {detail[:600]}')


def find_bundle():
    for b in call('GET', '/v1/bundleIds', params={'filter[identifier]': BUNDLE_ID, 'limit': 200})['data']:
        if b['attributes']['identifier'] == BUNDLE_ID:
            return b
    return None


def find_app():
    apps = call('GET', '/v1/apps', params={'filter[bundleId]': BUNDLE_ID})['data']
    return apps[0] if apps else None


def our_certificate():
    p12 = base64.b64decode(os.environ['DIST_CERT_P12'])
    _, cert, _ = pkcs12.load_key_and_certificates(p12, os.environ.get('DIST_CERT_PASSWORD', '').encode())
    for c in call('GET', '/v1/certificates', params={'limit': 200})['data']:
        a = c['attributes']
        if a.get('certificateType') in ('DISTRIBUTION', 'IOS_DISTRIBUTION') and int(a['serialNumber'], 16) == cert.serial_number:
            return c
    sys.exit('::error::The certificate in DIST_CERT_P12 is not an active Apple Distribution certificate of this team.')


def setup():
    b = find_bundle()
    if b:
        print(f'Bundle ID {BUNDLE_ID}: already registered')
    else:
        b = call('POST', '/v1/bundleIds', {'data': {'type': 'bundleIds', 'attributes': {
            'identifier': BUNDLE_ID, 'name': APP_NAME, 'platform': 'IOS'}}})['data']
        print(f'Bundle ID {BUNDLE_ID}: registered')
    cert = our_certificate()
    profiles = call('GET', f"/v1/bundleIds/{b['id']}/profiles", params={'limit': 200})['data']
    have = [p for p in profiles if p['attributes']['profileType'] == 'IOS_APP_STORE' and p['attributes']['profileState'] == 'ACTIVE'
            and p['attributes']['name'] == PROFILE_NAME]
    if have:
        print(f'Profile "{PROFILE_NAME}": already there')
    else:
        call('POST', '/v1/profiles', {'data': {'type': 'profiles',
             'attributes': {'name': PROFILE_NAME, 'profileType': 'IOS_APP_STORE'},
             'relationships': {'bundleId': {'data': {'type': 'bundleIds', 'id': b['id']}},
                               'certificates': {'data': [{'type': 'certificates', 'id': cert['id']}]}}}})
        print(f'Profile "{PROFILE_NAME}": made with certificate {cert["attributes"]["name"]}')
    app_record()


def app_record():
    app = find_app()
    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if app:
        msg = f"App record: **{app['attributes']['name']}** (Apple ID {app['id']}). Ready for TestFlight."
    else:
        msg = ('App record: **not made yet.** Apple does not let tools create it, so do this once by hand:\n'
               '1. Open https://appstoreconnect.apple.com/apps and click **+** > **New App**.\n'
               f'2. Platform iOS, name **{APP_NAME}** (any free name works), language English (U.S.), '
               f'bundle ID **{APP_NAME} - {BUNDLE_ID}**, SKU `{BUNDLE_ID.split('.')[-1]}`, Full Access.\n'
               '3. Then run the TestFlight workflow (or push a change).')
    print(msg)
    if summary:
        with open(summary, 'a') as f:
            f.write(msg + '\n')


def status():
    b = find_bundle()
    print(f"Bundle ID {BUNDLE_ID}: {'registered' if b else 'not registered (run setup)'}")
    app_record()
    app = find_app()
    if app:
        builds = call('GET', '/v1/builds', params={'filter[app]': app['id'], 'sort': '-uploadedDate', 'limit': 5,
                                                   'include': 'preReleaseVersion'})
        vers = {v['id']: v['attributes']['version'] for v in builds.get('included', [])}
        for x in builds['data']:
            pv = x['relationships']['preReleaseVersion']['data']
            print(f"  build {vers.get(pv['id'] if pv else '', '?')} ({x['attributes']['version']}): {x['attributes']['processingState']}, uploaded {x['attributes']['uploadedDate']}")


if __name__ == '__main__':
    {'setup': setup, 'status': status}.get(sys.argv[1] if len(sys.argv) > 1 else '', lambda: sys.exit(__doc__))()
