# Legt die App-ID (Bundle ID) im Apple-Entwicklerkonto an, falls sie noch fehlt.
import os, re, time, json, urllib.request, jwt
kid=os.environ['APPSTORE_KEY_ID'].strip(); iss=os.environ['APPSTORE_ISSUER_ID'].strip(); key=open(os.environ['KEY_PATH']).read()
# Nur die Form prüfen – die Werte selbst nie ausgeben.
for name,wert,muster in [('APPSTORE_KEY_ID',os.environ['APPSTORE_KEY_ID'],r'[A-Z0-9]{10}'),
    ('APPSTORE_ISSUER_ID',os.environ['APPSTORE_ISSUER_ID'],r'[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}'),
    ('APPLE_TEAM_ID',os.environ['APPLE_TEAM_ID'],r'[A-Z0-9]{10}')]:
    print(name, 'Form passt' if re.fullmatch(muster,wert) else ('hat Leerzeichen/Zeilenumbruch am Rand' if re.fullmatch(muster,wert.strip()) else 'Form passt NICHT'), flush=True)
tok=jwt.encode({'iss':iss,'iat':int(time.time()),'exp':int(time.time())+600,'aud':'appstoreconnect-v1'},key,algorithm='ES256',headers={'kid':kid,'typ':'JWT'})
BID='at.canzo.nukiswortwelt'
def api(path,data=None):
    r=urllib.request.Request('https://api.appstoreconnect.apple.com/v1/'+path,data=json.dumps(data).encode() if data else None,
        headers={'Authorization':'Bearer '+tok,'Content-Type':'application/json'},method='POST' if data else 'GET')
    return json.load(urllib.request.urlopen(r))
if api('bundleIds?filter[identifier]='+BID)['data']:
    print('App-ID ist schon da:',BID)
else:
    api('bundleIds',{'data':{'type':'bundleIds','attributes':{'identifier':BID,'name':'Nukis Wortwelt','platform':'IOS'}}})
    print('App-ID angelegt:',BID)
apps=api('apps?filter[bundleId]='+BID)['data']
if not apps:
    raise SystemExit('App fehlt in App Store Connect: bitte dort „Neue App“ mit Bundle-ID '+BID+' anlegen, dann neu starten.')
print('App in App Store Connect ist vorhanden.')
