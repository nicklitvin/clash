#!/usr/bin/env python3
"""Fills in the App Clip card (subtitle and picture) in every language of the listing, run by "Clatter: Apple setup":
clipcard.py setup | status

App Store Connect won't take the app for review while a language of the listing has no card. The English (U.S.) card was made
by hand on the version page. This only adds what is missing and never changes a card that is already filled in.
A new language in listing/metadata needs a line in SUBTITLE.
"""
import hashlib, os, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', '..', 'orbit-hop', 'scripts'))
import asc
from noads import get, ref

CLIP = 'com.nicklitvin.clatter.clip'
PICTURE = os.path.join(HERE, 'clip-card.png')
ENGLISH = 'Roll dice and play the first 3 rounds free'
SUBTITLE = {   # Apple allows 56 characters
    'en-US': ENGLISH, 'en-GB': ENGLISH, 'en-CA': ENGLISH, 'en-AU': ENGLISH,
    'es-ES': 'Tira los dados y juega gratis las 3 primeras rondas',
    'es-MX': 'Tira los dados y juega gratis las 3 primeras rondas',
    'fr-FR': 'Lancez les dés : les 3 premières manches sont gratuites',
    'fr-CA': 'Lancez les dés : les 3 premières manches sont gratuites',
    'de-DE': 'Würfle los und spiel die ersten 3 Runden gratis',
    'it': 'Tira i dadi e gioca gratis i primi 3 round',
    'pt-BR': 'Role os dados e jogue as 3 primeiras rodadas grátis',
    'ru': 'Бросай кубики: первые 3 раунда бесплатно',
    'tr': 'Zar at, ilk 3 turu ücretsiz oyna',
    'id': 'Lempar dadu dan mainkan 3 ronde pertama gratis',
    'vi': 'Gieo xúc xắc và chơi miễn phí 3 vòng đầu',
    'th': 'ทอยลูกเต๋าและเล่นฟรี 3 รอบแรก',
    'ar-SA': 'ارمِ النرد والعب أول 3 جولات مجانًا',
    'ja': 'サイコロを振って、最初の3ラウンドを無料でプレイ',
    'ko': '주사위를 굴려 첫 3라운드를 무료로 플레이하세요',
    'zh-Hans': '掷骰子，免费畅玩前 3 回合',
    'zh-Hant': '擲骰子，免費暢玩前 3 回合',
}


def upload(localization):
    data = open(PICTURE, 'rb').read()
    image = asc.call('POST', '/v1/appClipHeaderImages', {'data': {
        'type': 'appClipHeaderImages', 'attributes': {'fileName': os.path.basename(PICTURE), 'fileSize': len(data)},
        'relationships': {'appClipDefaultExperienceLocalization': ref('appClipDefaultExperienceLocalizations', localization)}}})['data']
    for op in image['attributes']['uploadOperations']:
        urllib.request.urlopen(urllib.request.Request(op['url'], method=op['method'], data=data[op['offset']:op['offset'] + op['length']],
                                                      headers={h['name']: h['value'] for h in op['requestHeaders']})).read()
    asc.call('PATCH', f"/v1/appClipHeaderImages/{image['id']}", {'data': {
        'type': 'appClipHeaderImages', 'id': image['id'],
        'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(data).hexdigest()}}})


def main(make):
    listing = os.path.join(HERE, '..', 'listing', 'metadata')
    languages = sorted(d for d in os.listdir(listing) if os.path.isdir(os.path.join(listing, d)))
    missing = [l for l in languages if l not in SUBTITLE]
    if missing:
        sys.exit(f'::error::No App Clip subtitle for {", ".join(missing)} in clipcard.py')
    app = asc.find_app()
    clip = next((c for c in get(f"/v1/apps/{app['id']}/appClips") or [] if c['attributes']['bundleId'] == CLIP), None)
    experiences = get(f"/v1/appClips/{clip['id']}/appClipDefaultExperiences") if clip else None
    if not experiences:
        print('App Clip card: not started yet. Make the English one on the version page first.')
        return
    if len(experiences) > 1:
        sys.exit(f'::error::{len(experiences)} App Clip cards found, so it is not clear which one is the draft. Nothing changed.')
    base, own = f"/v1/appClipDefaultExperiences/{experiences[0]['id']}", ref('appClipDefaultExperiences', experiences[0]['id'])
    print('App Clip card button:', experiences[0]['attributes'].get('action'))
    have = {l['attributes']['locale']: l for l in get(base + '/appClipDefaultExperienceLocalizations', {'limit': 200}) or []}
    for language in languages:
        l, did = have.get(language), []
        if make and not l:
            l = asc.call('POST', '/v1/appClipDefaultExperienceLocalizations', {'data': {
                'type': 'appClipDefaultExperienceLocalizations', 'attributes': {'locale': language, 'subtitle': SUBTITLE[language]},
                'relationships': {'appClipDefaultExperience': own}}})['data']
            did.append('subtitle')
        elif make and not l['attributes'].get('subtitle'):
            l = asc.call('PATCH', f"/v1/appClipDefaultExperienceLocalizations/{l['id']}", {'data': {
                'type': 'appClipDefaultExperienceLocalizations', 'id': l['id'], 'attributes': {'subtitle': SUBTITLE[language]}}})['data']
            did.append('subtitle')
        picture = l and get(f"/v1/appClipDefaultExperienceLocalizations/{l['id']}/appClipHeaderImage")
        if make and not picture:
            upload(l['id'])
            did.append('picture')
        if did:
            print(f"{language}: added {' and '.join(did)}")
        else:
            state = ((picture or {}).get('attributes', {}).get('assetDeliveryState') or {}).get('state')
            print(f"{language}: subtitle {'yes' if l and l['attributes'].get('subtitle') else 'MISSING'}, picture {state or 'MISSING'}")


if __name__ == '__main__':
    if sys.argv[1:] not in (['setup'], ['status']):
        sys.exit(__doc__)
    main(sys.argv[1] == 'setup')
