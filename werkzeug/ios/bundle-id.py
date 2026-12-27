# Legt die App-ID (Bundle ID) im Apple-Entwicklerkonto an, falls sie noch fehlt.
import os, time, json, urllib.request, jwt
kid=os.environ['APPSTORE_KEY_ID']; iss=os.environ['APPSTORE_ISSUER_ID']; key=open(os.environ['KEY_PATH']).read()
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
