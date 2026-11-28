import SwiftUI

@main
struct AmbuAssistWatchApp: App {
    var body: some Scene { WindowGroup { WatchHome() } }
}

struct Snapshot: Codable {
    let startedAt: Double
    let cycleAnchor: Double
    let cycleDuration: Double
    let adrenalineAnchor: Double?
}
struct Receipt: Codable { let id: String; let status: String }
struct BridgeState: Codable {
    let snapshot: Snapshot
    let fresh: Bool
    let commands: [Receipt]
}
struct Command: Codable { let id: String; let action: String; let occurredAt: Double }
struct BridgeRequest: Codable {
    let op: String
    let code: String
    var command: Command? = nil
}

@MainActor
final class WatchModel: ObservableObject {
    @Published var endpoint = ""
    @Published var code = ""
    @Published var state: BridgeState?
    @Published var message = "Ikke forbundet"
    @Published var pending: Command?
    @Published var updatedAt = Date.distantPast
    @Published var busy = false
    @Published var paired = false

    private func call(_ operation: String, command: Command? = nil) async throws -> BridgeState {
        guard var components = URLComponents(string: endpoint.trimmingCharacters(in: .whitespacesAndNewlines)),
              components.scheme == "https", components.host != nil,
              components.user == nil, components.password == nil else { throw URLError(.badURL) }
        components.path = "/api/watch-session"
        components.query = nil
        components.fragment = nil
        guard let url = components.url else { throw URLError(.badURL) }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(BridgeRequest(op: operation,
            code: code.lowercased().filter { !$0.isWhitespace }, command: command))
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else { throw URLError(.badServerResponse) }
        return try JSONDecoder().decode(BridgeState.self, from: data)
    }
    private func accept(_ next: BridgeState) {
        state = next
        updatedAt = Date()
        if let pending, let receipt = next.commands.first(where: { $0.id == pending.id }) {
            if receipt.status == "saved" { self.pending = nil; message = "Gemt på telefon" }
            else if receipt.status == "rejected" { self.pending = nil; message = "Afvist – kontrollér telefon" }
            else { message = "Afventer telefon" }
        } else if pending != nil { message = "Ikke bekræftet – prøv igen" }
        else { message = next.fresh ? "Forbundet" : "Telefon ikke tilgængelig" }
    }
    func poll() async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do { accept(try await call("watch")); paired = true }
        catch { updatedAt = .distantPast; message = "Ingen forbindelse" }
    }
    func record(_ action: String) async {
        guard !busy, pending == nil, state?.fresh == true, Date().timeIntervalSince(updatedAt) < 10 else { return }
        let command = Command(id: UUID().uuidString.lowercased(), action: action, occurredAt: Date().timeIntervalSince1970 * 1000)
        pending = command
        await retry()
    }
    func retry() async {
        guard !busy, let command = pending else { return }
        busy = true
        defer { busy = false }
        do { accept(try await call("record", command: command)) }
        catch { updatedAt = .distantPast; message = "Ikke bekræftet – kontrollér telefon" }
    }
}

struct WatchHome: View {
    @StateObject private var model = WatchModel()
    @State private var selected: String?
    @State private var confirmation = false

    private func elapsed(_ seconds: Double) -> String {
        let value = max(0, Int(seconds))
        return String(format: "%02d:%02d", value / 60, value % 60)
    }
    private func action(_ title: String, _ key: String) -> some View {
        Button(title) { selected = key; confirmation = true }
            .font(.caption.weight(.bold))
            .disabled(model.pending != nil || model.state?.fresh != true || Date().timeIntervalSince(model.updatedAt) >= 10)
    }
    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                Text("AMBUASSIST").font(.caption2.bold()).foregroundStyle(.yellow)
                Text("SIMULATION").font(.caption2.bold())
                if let state = model.state, model.paired {
                    TimelineView(.periodic(from: .now, by: 1)) { context in
                        let now = context.date.timeIntervalSince1970 * 1000
                        let fresh = state.fresh && context.date.timeIntervalSince(model.updatedAt) < 10
                        VStack(spacing: 2) {
                            Text(fresh ? "HLR-cyklus" : "Tider ikke synkroniseret").font(.caption2)
                            Text(elapsed(max(0, (now - state.snapshot.cycleAnchor) / 1000).truncatingRemainder(dividingBy: state.snapshot.cycleDuration)))
                                .font(.system(size: 37, weight: .bold, design: .monospaced)).foregroundStyle(.yellow)
                            Text("Total " + elapsed((now - state.snapshot.startedAt) / 1000)).font(.caption)
                            Text("Adrenalin " + (state.snapshot.adrenalineAnchor.map { elapsed((now - $0) / 1000) } ?? "–")).font(.caption)
                        }.opacity(fresh ? 1 : 0.55)
                    }
                    action("Adrenalin givet", "adrenaline").tint(.blue)
                    action("Amiodaron givet", "amiodarone").tint(.blue)
                    action("Stød · VF", "shock_vf").tint(.yellow)
                    action("Stød · pVT", "shock_pvt").tint(.yellow)
                    action("Stød ikke givet", "no_shock")
                    if model.pending != nil { Button("Prøv igen") { Task { await model.retry() } } }
                    Text(model.message).font(.caption2)
                    Button("Afbryd") { model.paired = false; model.state = nil; model.pending = nil; model.code = ""; model.message = "Ikke forbundet" }
                        .disabled(model.pending != nil || model.busy)
                } else {
                    TextField("Preview HTTPS URL", text: $model.endpoint)
                    TextField("Kode fra telefon", text: $model.code)
                    Button("Forbind") { Task { await model.poll() } }.disabled(model.busy)
                    Text(model.message).font(.caption2)
                }
            }
        }
        .confirmationDialog("Registrér udført handling?", isPresented: $confirmation, titleVisibility: .visible) {
            Button("Registrér") { if let selected { Task { await model.record(selected) } } }
            Button("Annuller", role: .cancel) {}
        }
        .task(id: model.paired) {
            guard model.paired else { return }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(2))
                if Task.isCancelled { return }
                await model.poll()
            }
        }
    }
}
