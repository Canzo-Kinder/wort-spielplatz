# Merk-Spiel: die Satzteile („Tipp zuerst auf“, „den Apfel“ …) als fertige Tondaten (np/*.pcm: 22050 Hz, mono, 16 bit).
# So muss das iPhone sie nicht selbst entschlüsseln (das hing dort). Nach neuen Merk-Wörtern oder neu aufgenommenen Clips ausführen:
#   python3 werkzeug/merk-pcm.py 1913.mp3 1961.mp3 …   (Liste = MERKPCM in index.html), danach sw-erneuern.py
import os,sys,subprocess,re,json
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(R+'/np',exist_ok=True)
for f in sys.argv[1:]:
  subprocess.run(['ffmpeg','-v','error','-y','-i',R+'/n/'+f,'-ac','1','-ar','22050','-f','s16le',R+'/np/'+f[:-4]+'.pcm'],check=True)
sw=open(R+'/sw.js').read();m=re.search(r"const CORE=(\[.*?\]);",sw,re.S);core=[x for x in json.loads(m.group(1)) if not x.startswith('np/')]
core+=['np/'+x for x in sorted(os.listdir(R+'/np'))]
open(R+'/sw.js','w').write(sw[:m.start(1)]+json.dumps(core)+sw[m.end(1):]);print(len(sys.argv)-1,'Tondateien, CORE',len(core))
