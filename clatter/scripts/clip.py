#!/usr/bin/env python3
"""Signing for the App Clip, run by the "Clatter: Apple setup" workflow:  clip.py setup | status

Apple only lets a person register an App Clip ID (it has to be tied to its app). Once that is done this makes the clip's
App Store profile, and renews the app's own CI profile, which has to list the clip. Certificates are never touched.
"""
import base64, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'orbit-hop', 'scripts'))
import asc

APP, CLIP = 'com.nicklitvin.clatter', 'com.nicklitvin.clatter.Clip'
HOW = f"""The App Clip ID is not registered yet. Once, by hand:
1. Open https://developer.apple.com/account/resources/identifiers/add/bundleId
2. Pick "App IDs", then "App Clip". Parent App ID: Clatter ({APP}).
3. Description: Clatter Clip. Bundle ID ending: Clip (so the whole ID is {CLIP}). Register.
4. Run this workflow again."""


def bundle(identifier):
    asc.BUNDLE_ID = identifier
    return asc.find_bundle()


def profiles(b):
    return [p for p in asc.call('GET', f"/v1/bundleIds/{b['id']}/profiles", params={'limit': 200})['data']
            if p['attributes']['profileType'] == 'IOS_APP_STORE']


def good(p, entitlement):
    return p['attributes']['profileState'] == 'ACTIVE' and entitlement.encode() in base64.b64decode(p['attributes'].get('profileContent') or '')


def ensure(b, name, entitlement, change):
    mine = [p for p in profiles(b) if p['attributes']['name'] == name]
    if any(good(p, entitlement) for p in mine):
        print(f'Profile "{name}": ready for the App Clip')
        return True
    if not change:
        print(f'Profile "{name}": needs making or renewing (run setup)')
        return False
    cert = asc.our_certificate()
    for p in mine:   # only the profile these workflows made themselves, to make it again under the same name
        asc.call('DELETE', f"/v1/profiles/{p['id']}")
    made = asc.call('POST', '/v1/profiles', {'data': {'type': 'profiles', 'attributes': {'name': name, 'profileType': 'IOS_APP_STORE'},
                    'relationships': {'bundleId': {'data': {'type': 'bundleIds', 'id': b['id']}}, 'certificates': {'data': [{'type': 'certificates', 'id': cert['id']}]}}}})['data']
    ok = good(made, entitlement)
    print(f'Profile "{name}": made' if ok else f'::warning::Profile "{name}" was made but does not list {entitlement}. Was {CLIP} registered as an App Clip of {APP}?')
    return ok


def main(change):
    clip = bundle(CLIP)
    if not clip:
        print('::warning::App Clip ID not registered yet, so builds go out without the clip')
        print(HOW)
        if os.environ.get('GITHUB_STEP_SUMMARY'):
            open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write('\n' + HOW + '\n')
        return
    if ensure(clip, 'Clatter Clip App Store CI', 'com.apple.developer.parent-application-identifiers', change):
        ensure(bundle(APP), 'Clatter App Store CI', 'com.apple.developer.associated-appclip-app-identifiers', change)


if __name__ == '__main__':
    main(sys.argv[1:] == ['setup'])
