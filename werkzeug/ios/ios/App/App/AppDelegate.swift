import UIKit
import Capacitor
import AVFoundation
import Speech

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}

// MARK: - Nukis Ohr

/// Startseite der App: meldet das eigene Mikrofon-Werkzeug „NukiOhr“ bei der Web-App an.
class NukiViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NukiOhrPlugin())
    }
}

/// Zuhören und Aufnehmen direkt in der App statt über den Web-Teil (WebKit).
/// Grund: Benutzt WebKit das Mikrofon, bleibt der Ton danach oft im leisen Telefon-Modus und der orange Punkt an.
/// Hier wird das Mikrofon ohne Sprachverarbeitung geöffnet und danach vollständig wieder freigegeben.
/// Aufnahmen bleiben im Arbeitsspeicher und gehen nur an die eigene Web-App. Alle Zustände nur im Haupt-Thread anfassen.
@objc(NukiOhrPlugin)
class NukiOhrPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "NukiOhrPlugin"
    let jsName = "NukiOhr"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "warte", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pegel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopp", returnType: CAPPluginReturnPromise)
    ]

    private var engine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var lauf = 0            // jede Runde hat eine Nummer, späte Meldungen alter Runden werden ignoriert
    private var aktiv = false
    private var sprache = false
    private var nurSpiel = false    // Stimm-Spiele: nur die letzten Töne behalten, nichts aufnehmen
    private var stuecke = 0
    private var stueckLaenge = 0
    private var alts: [String] = []
    private var samples: [Float] = []
    private var rate: Double = 44100
    private var pegelWert: Float = 0
    private var pause: Timer?
    private var ende: Timer?
    private var wartend: CAPPluginCall?
    private var ergebnis: [String: Any]?

    // start({art:"sprache"|"aufnahme"|"spiel", maxMs}) – fertig, sobald das Mikrofon wirklich zuhört
    @objc func start(_ call: CAPPluginCall) {
        let mitSprache = (call.getString("art") ?? "sprache") == "sprache"
        let maxMs = call.getDouble("maxMs") ?? 7000
        DispatchQueue.main.async {
            self.beenden(nil)
            self.ergebnis = nil
            self.lauf += 1
            self.nurSpiel = call.getString("art") == "spiel"
            self.stuecke = 0
            let nr = self.lauf
            self.erlaubnis(mitSprache) { ok in
                guard nr == self.lauf else { call.reject("abgebrochen", "aborted"); return }
                guard ok else { call.reject("nicht erlaubt", "not-allowed"); return }
                do {
                    try self.oeffnen(mitSprache, nr, maxMs)
                    call.resolve()
                } catch {
                    self.freigeben()
                    call.reject("Mikrofon geht nicht: \(error.localizedDescription)", "audio-capture")
                }
            }
        }
    }

    // warte() – kommt zurück, wenn fertig zugehört wurde und das Mikrofon wieder aus ist
    @objc func warte(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let e = self.ergebnis { self.ergebnis = nil; call.resolve(e); return }
            guard self.aktiv else { call.resolve(["alts": [String](), "error": "aborted"]); return }
            self.wartend = call
        }
    }

    @objc func pegel(_ call: CAPPluginCall) {
        let n = call.getInt("n") ?? 0
        DispatchQueue.main.async {
            // Von einem anderen Ton unterbrochen: weiterhören
            if self.aktiv, self.nurSpiel, let e = self.engine, !e.isRunning { try? e.start() }
            var a: [String: Any] = ["v": Double(self.pegelWert), "an": self.aktiv, "z": self.stuecke, "l": self.stueckLaenge, "rate": self.rate]
            if n > 0 { a["t"] = Array(self.samples.suffix(n)).withUnsafeBytes { Data($0) }.base64EncodedString() }
            call.resolve(a)
        }
    }

    @objc func stopp(_ call: CAPPluginCall) {
        let abbrechen = call.getBool("abbrechen") ?? false
        DispatchQueue.main.async {
            if abbrechen { self.lauf += 1; self.beenden("aborted") } else { self.fertigHoeren() }
            call.resolve()
        }
    }

    private func erlaubnis(_ mitSprache: Bool, _ fertig: @escaping (Bool) -> Void) {
        AVAudioSession.sharedInstance().requestRecordPermission { ok in
            guard ok, mitSprache else { DispatchQueue.main.async { fertig(ok) }; return }
            SFSpeechRecognizer.requestAuthorization { st in DispatchQueue.main.async { fertig(st == .authorized) } }
        }
    }

    private func fehler(_ t: String) -> NSError { NSError(domain: "NukiOhr", code: 1, userInfo: [NSLocalizedDescriptionKey: t]) }

    private func oeffnen(_ mitSprache: Bool, _ nr: Int, _ maxMs: Double) throws {
        let session = AVAudioSession.sharedInstance()
        // „default“ statt „measurement“/„voiceChat“ und Lautsprecher statt Hörmuschel: so bleibt die Lautstärke gleich
        try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .mixWithOthers, .allowBluetoothA2DP])
        try session.setActive(true)
        let e = AVAudioEngine()
        let input = e.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else { throw fehler("kein Mikrofon") }

        samples = []; alts = []; pegelWert = 0; rate = format.sampleRate; sprache = mitSprache
        var req: SFSpeechAudioBufferRecognitionRequest?
        if mitSprache {
            guard let rec = SFSpeechRecognizer(locale: Locale(identifier: "de-DE")), rec.isAvailable else { throw fehler("keine Spracherkennung") }
            let r = SFSpeechAudioBufferRecognitionRequest()
            r.shouldReportPartialResults = true
            req = r
            request = r
            task = rec.recognitionTask(with: r) { [weak self] res, err in
                let texte = res.map { x in [x.bestTranscription.formattedString] + x.transcriptions.map { $0.formattedString } }
                let final = res?.isFinal ?? false
                DispatchQueue.main.async { self?.gehoert(nr, texte, final, err != nil) }
            }
        }
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buf, _ in
            req?.append(buf)
            guard let ch = buf.floatChannelData else { return }
            let teil = Array(UnsafeBufferPointer(start: ch[0], count: Int(buf.frameLength)))
            let spitze = teil.reduce(Float(0)) { max($0, abs($1)) }
            DispatchQueue.main.async {
                guard let s = self, nr == s.lauf, s.aktiv else { return }
                s.pegelWert = spitze
                s.stuecke += 1
                s.stueckLaenge = teil.count
                if !s.sprache { s.samples.append(contentsOf: teil) }
                if s.nurSpiel && s.samples.count > 32768 { s.samples.removeFirst(s.samples.count - 16384) }
            }
        }
        engine = e
        e.prepare()
        try e.start()
        aktiv = true
        ende = Timer.scheduledTimer(withTimeInterval: maxMs / 1000, repeats: false) { [weak self] _ in self?.fertigHoeren() }
    }

    private func gehoert(_ nr: Int, _ texte: [String]?, _ final: Bool, _ fehler: Bool) {
        guard nr == lauf, aktiv else { return }
        if let t = texte?.filter({ !$0.isEmpty }), !t.isEmpty {
            var neu: [String] = []
            for x in t where !neu.contains(x) { neu.append(x) }
            let geaendert = neu.first != alts.first
            alts = Array(neu.prefix(5))
            // Kind ist fertig, wenn sich etwa eine Sekunde nichts mehr ändert
            if geaendert && !final {
                pause?.invalidate()
                pause = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: false) { [weak self] _ in self?.fertigHoeren() }
            }
        }
        if final || fehler { beenden(alts.isEmpty ? "no-speech" : nil) }
    }

    /// Mikrofon zu, bei Spracherkennung noch kurz auf das endgültige Wort warten
    private func fertigHoeren() {
        guard aktiv else { return }
        guard sprache else { beenden(nil); return }
        let nr = lauf
        pause?.invalidate(); pause = nil
        ende?.invalidate(); ende = nil
        motorAus()
        request?.endAudio()
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in
            guard let s = self, nr == s.lauf, s.aktiv else { return }
            s.beenden(s.alts.isEmpty ? "no-speech" : nil)
        }
    }

    private func motorAus() {
        if let e = engine { e.inputNode.removeTap(onBus: 0); e.stop(); e.reset() }
        engine = nil
        pegelWert = 0
    }

    private func beenden(_ err: String?) {
        let war = aktiv
        aktiv = false
        freigeben()
        guard war else { return }
        var e: [String: Any] = ["alts": alts]
        if let err = err { e["error"] = err }
        if !sprache && !nurSpiel && err == nil && !samples.isEmpty { e["wav"] = wav().base64EncodedString() }
        samples = []
        if let c = wartend { wartend = nil; c.resolve(e) } else { ergebnis = e }
    }

    /// Alles zu: Motor, Erkennung und Ton-Sitzung. Erst dann geht der orange Punkt aus und der Ton zurück auf normal.
    private func freigeben() {
        pause?.invalidate(); pause = nil
        ende?.invalidate(); ende = nil
        motorAus()
        task?.cancel(); task = nil
        request = nil
        sitzungZu(3)
    }

    private func sitzungZu(_ versuche: Int) {
        guard !aktiv else { return }
        let session = AVAudioSession.sharedInstance()
        guard session.category == .playAndRecord else { return }
        do {
            try session.setActive(false, options: .notifyOthersOnDeactivation)
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        } catch {
            if versuche > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [weak self] in self?.sitzungZu(versuche - 1) } }
        }
    }

    private func wav() -> Data {
        var d = Data()
        func u32(_ v: Int) { withUnsafeBytes(of: UInt32(v).littleEndian) { d.append(contentsOf: $0) } }
        func u16(_ v: Int) { withUnsafeBytes(of: UInt16(v).littleEndian) { d.append(contentsOf: $0) } }
        let n = samples.count * 2, r = Int(rate)
        d.append(contentsOf: Array("RIFF".utf8)); u32(36 + n); d.append(contentsOf: Array("WAVEfmt ".utf8))
        u32(16); u16(1); u16(1); u32(r); u32(r * 2); u16(2); u16(16)
        d.append(contentsOf: Array("data".utf8)); u32(n)
        let ints = samples.map { Int16(max(-1, min(1, $0)) * 32767).littleEndian }
        ints.withUnsafeBytes { d.append(contentsOf: $0) }
        return d
    }
}
