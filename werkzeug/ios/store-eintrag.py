# Trägt Texte und Bilder aus werkzeug/ios/store/ in App Store Connect ein – NUR bei Nukis Wortwelt, NUR in leere Felder.
# Reicht nichts zur Prüfung ein und ändert weder Preis, Datenschutz-Angaben noch Kontakt.
# Das Repo ist öffentlich, die Protokolle also auch: nie Inhalte aus dem Apple-Konto ausgeben, nur „geklappt“ oder „Fehler“.
import os, sys, time, json, glob, hashlib, urllib.request, urllib.error, jwt
BID='at.canzo.nukiswortwelt'; HIER=os.path.join(os.path.dirname(os.path.abspath(__file__)),'store')
OFFEN={'PREPARE_FOR_SUBMISSION','DEVELOPER_REJECTED','REJECTED','METADATA_REJECTED','INVALID_BINARY'}
class Fehler(Exception): pass
def tok():
    return jwt.encode({'iss':os.environ['APPSTORE_ISSUER_ID'].strip(),'iat':int(time.time()),'exp':int(time.time())+600,'aud':'appstoreconnect-v1'},
        os.environ['APPSTORE_KEY_P8'],algorithm='ES256',headers={'kid':os.environ['APPSTORE_KEY_ID'].strip(),'typ':'JWT'})
def api(m,pfad,data=None):
    r=urllib.request.Request('https://api.appstoreconnect.apple.com/v1/'+pfad,data=json.dumps(data).encode() if data else None,
        headers={'Authorization':'Bearer '+tok(),'Content-Type':'application/json'},method=m)
    try: b=urllib.request.urlopen(r,timeout=60).read()
    except urllib.error.HTTPError as e:
        try: k=', '.join(sorted({x.get('code','')+' '+str((x.get('source') or {}).get('pointer','')) for x in json.loads(e.read())['errors']}))
        except Exception: k=''
        raise Fehler(f'{e.code} {k}')
    return json.loads(b) if b else {}
def leer_fuellen(art,obj,soll):
    neu={k:v for k,v in soll.items() if not obj['attributes'].get(k)}
    if neu: api('PATCH',f"{art}/{obj['id']}",{'data':{'type':art,'id':obj['id'],'attributes':neu}})
def deutsch(liste): return next((x for x in liste if x['attributes']['locale'].startswith('de')),None)
def bilder(lok,typ,dateien):
    sets=api('GET',f'appStoreVersionLocalizations/{lok}/appScreenshotSets?limit=50')['data']
    s=next((x for x in sets if x['attributes']['screenshotDisplayType']==typ),None)
    if s and api('GET',f"appScreenshotSets/{s['id']}/appScreenshots?limit=20")['data']: return 'schon da, nichts geändert'
    if not s: s=api('POST','appScreenshotSets',{'data':{'type':'appScreenshotSets','attributes':{'screenshotDisplayType':typ},'relationships':{'appStoreVersionLocalization':{'data':{'type':'appStoreVersionLocalizations','id':lok}}}}})['data']
    ids=[]
    for f in dateien:
        b=open(f,'rb').read()
        d=api('POST','appScreenshots',{'data':{'type':'appScreenshots','attributes':{'fileName':os.path.basename(f),'fileSize':len(b)},'relationships':{'appScreenshotSet':{'data':{'type':'appScreenshotSets','id':s['id']}}}}})['data']
        for o in d['attributes']['uploadOperations']:
            urllib.request.urlopen(urllib.request.Request(o['url'],data=b[o['offset']:o['offset']+o['length']],headers={h['name']:h['value'] for h in o['requestHeaders']},method=o['method']),timeout=120).read()
        api('PATCH',f"appScreenshots/{d['id']}",{'data':{'type':'appScreenshots','id':d['id'],'attributes':{'uploaded':True,'sourceFileChecksum':hashlib.md5(b).hexdigest()}}})
        ids.append(d['id'])
    for _ in range(40):
        st=[api('GET',f'appScreenshots/{i}')['data']['attributes']['assetDeliveryState']['state'] for i in ids]
        if 'FAILED' in st: raise Fehler('Apple nimmt ein Bild nicht an')
        if all(x=='COMPLETE' for x in st): return f'geklappt ({len(ids)} Bilder)'
        time.sleep(6)
    raise Fehler('Apple verarbeitet die Bilder noch')
schlecht=0
def schritt(name,f):
    global schlecht
    try: print(name+':',f() or 'geklappt',flush=True)
    except Exception as e: schlecht+=1; print(name+': Fehler',e if isinstance(e,Fehler) else type(e).__name__,flush=True)
T=json.load(open(os.path.join(HIER,'texte.json'),encoding='utf-8'))
try:
    apps=[a for a in api('GET','apps?filter[bundleId]='+BID)['data'] if a['attributes']['bundleId']==BID]
    if len(apps)!=1: raise Fehler('App nicht gefunden')
    app=apps[0]['id']
    v=next((x for x in api('GET',f'apps/{app}/appStoreVersions?filter[platform]=IOS&limit=10')['data'] if x['attributes'].get('appStoreState') in OFFEN),None)
    if not v: raise Fehler('keine bearbeitbare Version')
    info=next((x for x in api('GET',f'apps/{app}/appInfos')['data'] if (x['attributes'].get('state') or x['attributes'].get('appStoreState')) in OFFEN),None)
    lok=deutsch(api('GET',f"appStoreVersions/{v['id']}/appStoreVersionLocalizations")['data'])
    if not lok: lok=api('POST','appStoreVersionLocalizations',{'data':{'type':'appStoreVersionLocalizations','attributes':{'locale':'de-DE'},'relationships':{'appStoreVersion':{'data':{'type':'appStoreVersions','id':v['id']}}}}})['data']
except Exception as e:
    print('Vorbereitung: Fehler',e if isinstance(e,Fehler) else type(e).__name__); sys.exit(1)
def f_info():
    if not info: raise Fehler('kein bearbeitbarer Eintrag')
    l=deutsch(api('GET',f"appInfos/{info['id']}/appInfoLocalizations")['data'])
    if not l: raise Fehler('deutscher Eintrag fehlt')
    leer_fuellen('appInfoLocalizations',l,T['info'])
schritt('Untertitel und Datenschutz-Adresse',f_info)
schritt('Beschreibung, Suchwörter, Werbetext, Support-Adresse',lambda:leer_fuellen('appStoreVersionLocalizations',lok,T['version']))
schritt('Copyright',lambda:leer_fuellen('appStoreVersions',v,{'copyright':T['copyright']}))
schritt('iPhone-Bilder',lambda:bilder(lok['id'],'APP_IPHONE_67',sorted(glob.glob(HIER+'/iPhone_*.jpg'))))
schritt('iPad-Bilder',lambda:bilder(lok['id'],'APP_IPAD_PRO_3GEN_129',sorted(glob.glob(HIER+'/iPad_*.jpg'))))
print('Nichts wurde zur Prüfung eingereicht.')
sys.exit(1 if schlecht else 0)
