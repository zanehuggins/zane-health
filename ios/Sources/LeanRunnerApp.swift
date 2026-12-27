import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WebKit

@main
struct LeanRunnerApp: App {
    @StateObject private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            NavigationStack {
                BundledWebView(model: model)
                    .navigationTitle("Lean Runner")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .topBarTrailing) {
                            Button("Sync", systemImage: "arrow.triangle.2.circlepath") { model.showSync = true }
                        }
                    }
            }
            .sheet(isPresented: $model.showSync) { SyncSettings(model: model) }
            .task { await model.connectSaved() }
        }
    }
}

struct SyncSettings: View {
    @ObservedObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var password = ""
    @State private var showImporter = false
    @State private var confirmReplace = false
    @State private var confirmImport = false
    @State private var importURL: URL?

    var body: some View {
        NavigationStack {
            Form {
                Section("Private Activity archive") {
                    Text(model.status).font(.subheadline)
                    SecureField("Activity password", text: $password)
                        .textContentType(.password)
                        .autocorrectionDisabled()
                    Button("Connect Bunny") {
                        Task {
                            await model.connect(password: password)
                            password = ""
                        }
                    }
                    .disabled(password.isEmpty || model.isBusy)
                    Button("Import archive JSON") { showImporter = true }
                }
                Section("Apple Health") {
                    Button("Sync recent activity") { Task { await model.syncHealth() } }
                        .disabled(!model.isConnected || model.isBusy || model.hasPendingEdits)
                    Text("Reads the last 30 days of Move, Exercise, and Stand summaries plus workouts, and today's half-hour activity samples, after you grant Health permission. Sync runs when you open the app or tap this button.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                if model.hasPendingEdits {
                    Section("Local edits") {
                        Text("Your iPhone has changes that are not in Bunny. Replacing the Bunny copy also replaces edits made elsewhere since your last sync.")
                            .font(.footnote)
                        Button("Replace Bunny with iPhone copy", role: .destructive) { confirmReplace = true }
                            .disabled(!model.isConnected || model.isBusy)
                    }
                }
                if model.isConnected {
                    Section {
                        Button("Disconnect Bunny", role: .destructive) { model.disconnect() }
                    }
                }
            }
            .navigationTitle("Activity sync")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } } }
            .fileImporter(isPresented: $showImporter, allowedContentTypes: [.json]) { result in
                if case .success(let url) = result {
                    if model.hasLocalArchive() {
                        importURL = url
                        confirmImport = true
                    } else {
                        model.importArchive(from: url)
                    }
                }
            }
            .confirmationDialog("Replace the iPhone archive?", isPresented: $confirmImport) {
                Button("Replace iPhone archive", role: .destructive) {
                    if let importURL { model.importArchive(from: importURL) }
                    importURL = nil
                }
            } message: {
                Text("Your current iPhone archive will be replaced by the selected JSON file.")
            }
            .confirmationDialog("Replace the Bunny archive?", isPresented: $confirmReplace) {
                Button("Replace Bunny archive", role: .destructive) { Task { await model.uploadLocalCopy() } }
            } message: {
                Text("The iPhone archive will replace the current Bunny copy, including any newer edits made elsewhere.")
            }
        }
    }
}

struct BundledWebView: UIViewRepresentable {
    @ObservedObject var model: AppModel

    func makeCoordinator() -> Coordinator { Coordinator(model: model) }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        configuration.allowsInlineMediaPlayback = true
        configuration.websiteDataStore = .default()
        configuration.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "activityBridge")
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.96, green: 0.97, blue: 0.98, alpha: 1)
        model.webView = webView
        if let directory = Bundle.main.resourceURL?.appendingPathComponent("WebContent", isDirectory: true) {
            webView.loadFileURL(directory.appendingPathComponent("index.html"), allowingReadAccessTo: directory)
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
        let model: AppModel

        init(model: AppModel) { self.model = model }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
            guard let body = message.body as? [String: Any], let action = body["action"] as? String else {
                replyHandler(nil, "Invalid app request")
                return
            }
            Task { @MainActor in
                switch action {
                case "load": replyHandler(model.loadForWeb(), nil)
                case "save":
                    guard let archive = body["archive"] as? [String: Any] else { replyHandler(nil, "Invalid archive"); return }
                    let status = await model.saveFromWeb(archive)
                    replyHandler(["status": status], nil)
                case "showSync":
                    model.showSync = true
                    replyHandler(["status": model.status], nil)
                case "loadChecks":
                    replyHandler(["checks": model.loadChecks()], nil)
                case "saveChecks":
                    guard let checks = body["checks"] as? [Bool] else { replyHandler(nil, "Invalid tracker data"); return }
                    model.saveChecks(checks)
                    replyHandler(["status": "Saved"], nil)
                case "export":
                    guard let name = body["name"] as? String, let contents = body["contents"] as? String else {
                        replyHandler(nil, "Invalid export")
                        return
                    }
                    do {
                        let safeName = URL(fileURLWithPath: name).lastPathComponent
                        let url = FileManager.default.temporaryDirectory.appendingPathComponent(safeName)
                        try Data(contents.utf8).write(to: url, options: .atomic)
                        if let presenter = model.webView?.window?.rootViewController {
                            let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
                            presenter.present(share, animated: true)
                        }
                        replyHandler(["status": "Export ready"], nil)
                    } catch {
                        replyHandler(nil, error.localizedDescription)
                    }
                default: replyHandler(nil, "Unknown app request")
                }
            }
        }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url { UIApplication.shared.open(url) }
            return nil
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if navigationAction.targetFrame?.isMainFrame == true,
               let url = navigationAction.request.url, !url.isFileURL,
               navigationAction.navigationType == .linkActivated {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
            } else {
                decisionHandler(.allow)
            }
        }

        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            let alert = UIAlertController(title: "Lean Runner", message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
            webView.window?.rootViewController?.present(alert, animated: true)
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            let alert = UIAlertController(title: "Lean Runner", message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title: "Continue", style: .default) { _ in completionHandler(true) })
            webView.window?.rootViewController?.present(alert, animated: true)
        }
    }
}
