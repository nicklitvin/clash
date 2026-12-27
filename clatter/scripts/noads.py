#!/usr/bin/env python3
"""Makes Clatter's "Remove ads" in-app purchase in App Store Connect: name, $1.99 price, countries and review picture.

  python3 clatter/scripts/noads.py setup    make what is missing (never changes what is already there)
  python3 clatter/scripts/noads.py status   only show how it stands

Run by the "Clatter: Apple setup" workflow, with the same environment as orbit-hop/scripts/asc.py.
"""
import hashlib, json, os, sys, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'orbit-hop', 'scripts'))
import asc

PRODUCT, PRICE = 'com.nicklitvin.clatter.noads', '1.99'
PICTURE = os.path.join(HERE, 'noads-review.png')


def get(path, params=None):
    """Like asc.call, but None when there is nothing there yet."""
    url = asc.API + path + ('?' + urllib.parse.urlencode(params) if params else '')
    req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + asc.token()})
    try:
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read())['data']
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        sys.exit(f'::error::App Store Connect said {e.code} for GET {path}: {e.read().decode(errors="replace")[:600]}')


def ref(kind, id):
    return {'data': {'type': kind, 'id': id}}


def main(make):
    app = asc.find_app()
    if not app:
        sys.exit('::error::Make the app record first.')
    find = lambda: next((p for p in get(f"/v1/apps/{app['id']}/inAppPurchasesV2", {'filter[productId]': PRODUCT}) or []
                         if p['attributes']['productId'] == PRODUCT), None)
    iap = find()
    if not iap:
        if not make:
            print(f'{PRODUCT}: not made yet')
            return
        iap = asc.call('POST', '/v2/inAppPurchases', {'data': {'type': 'inAppPurchases', 'attributes': {
            'name': 'Remove ads', 'productId': PRODUCT, 'inAppPurchaseType': 'NON_CONSUMABLE',
            'reviewNote': 'In Settings (the gear), tap Remove ads. It removes the banner ad in the shop between rounds. Restore purchase is next to it.'},
            'relationships': {'app': ref('apps', app['id'])}}})['data']
        print(f'{PRODUCT}: made')
    id, base = iap['id'], f"/v2/inAppPurchases/{iap['id']}"
    own = ref('inAppPurchases', id)

    have = bool(get(base + '/inAppPurchaseLocalizations'))
    if make and not have:
        asc.call('POST', '/v1/inAppPurchaseLocalizations', {'data': {'type': 'inAppPurchaseLocalizations', 'attributes': {
            'name': 'Remove ads', 'locale': 'en-US', 'description': 'No more ads in the shop, for good'},
            'relationships': {'inAppPurchaseV2': own}}})
        have = 'made'
    print('name and description:', have)

    have = bool(get(base + '/inAppPurchaseAvailability'))
    if make and not have:
        lands = [{'type': 'territories', 'id': t['id']} for t in get('/v1/territories', {'limit': 200})]
        asc.call('POST', '/v1/inAppPurchaseAvailabilities', {'data': {'type': 'inAppPurchaseAvailabilities',
                 'attributes': {'availableInNewTerritories': True},
                 'relationships': {'inAppPurchase': own, 'availableTerritories': {'data': lands}}}})
        have = f'{len(lands)} countries'
    print('for sale:', have)

    plan = get(base + '/iapPriceSchedule')
    have = bool(plan and get(f"/v1/inAppPurchasePriceSchedules/{plan['id']}/manualPrices"))
    if make and not have:
        points = get(base + '/pricePoints', {'filter[territory]': 'USA', 'limit': 8000})
        point = next((p['id'] for p in points if float(p['attributes']['customerPrice']) == float(PRICE)), None)
        if not point:
            sys.exit(f'::error::No ${PRICE} price point found')
        asc.call('POST', '/v1/inAppPurchasePriceSchedules', {
            'data': {'type': 'inAppPurchasePriceSchedules', 'relationships': {
                'inAppPurchase': own, 'baseTerritory': ref('territories', 'USA'),
                'manualPrices': {'data': [{'type': 'inAppPurchasePrices', 'id': '${price}'}]}}},
            'included': [{'type': 'inAppPurchasePrices', 'id': '${price}', 'attributes': {'startDate': None},
                          'relationships': {'inAppPurchaseV2': own, 'inAppPurchasePricePoint': ref('inAppPurchasePricePoints', point)}}]})
        have = '$' + PRICE
    print('price:', have)

    have = bool(get(base + '/appStoreReviewScreenshot'))
    if make and not have:
        data = open(PICTURE, 'rb').read()
        shot = asc.call('POST', '/v1/inAppPurchaseAppStoreReviewScreenshots', {'data': {
            'type': 'inAppPurchaseAppStoreReviewScreenshots', 'attributes': {'fileName': os.path.basename(PICTURE), 'fileSize': len(data)},
            'relationships': {'inAppPurchaseV2': own}}})['data']
        for op in shot['attributes']['uploadOperations']:
            urllib.request.urlopen(urllib.request.Request(op['url'], method=op['method'], data=data[op['offset']:op['offset'] + op['length']],
                                                          headers={h['name']: h['value'] for h in op['requestHeaders']})).read()
        asc.call('PATCH', f"/v1/inAppPurchaseAppStoreReviewScreenshots/{shot['id']}", {'data': {
            'type': 'inAppPurchaseAppStoreReviewScreenshots', 'id': shot['id'],
            'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(data).hexdigest()}}})
        have = 'uploaded'
    print('review picture:', have)
    print(f"{PRODUCT}: {find()['attributes']['state']}")


if __name__ == '__main__':
    if sys.argv[1:] not in (['setup'], ['status']):
        sys.exit(__doc__)
    main(sys.argv[1] == 'setup')
