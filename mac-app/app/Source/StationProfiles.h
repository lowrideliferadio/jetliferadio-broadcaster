#pragma once
#include <juce_core/juce_core.h>
#include "platform/SecretStore.h"

// Built-in stations the Mac app can GO LIVE on. Credentials are stored per-station
// in the Keychain (never in this file). Switching stations does not overwrite the
// other station's saved URL, token or DJ password.
struct StationProfile {
    const char* id;
    const char* name;
    const char* serverUrl;   // HTTPS control-room / remote-link API
    const char* liveHost;    // Icecast source host for GO LIVE
    const char* livePort;
    const char* liveMount;
    const char* liveUser;
};

inline const StationProfile kStations[] = {
    { "lowride", "Lowride Life Radio",
      "https://stream.lowrideliferadio.com", "stream.lowrideliferadio.com",
      "8000", "/live", "source" },
    { "jetlife", "Jet Life Radio",
      "https://stream.jetliferadio.com", "stream.jetliferadio.com",
      "8000", "/live", "source" },
};

inline int stationCount() noexcept { return (int) (sizeof(kStations) / sizeof(kStations[0])); }

inline const StationProfile& stationAt(int i) noexcept {
    if (i < 0 || i >= stationCount()) return kStations[0];
    return kStations[i];
}

inline int indexOfStation(const juce::String& id) noexcept {
    for (int i = 0; i < stationCount(); ++i)
        if (id == kStations[i].id) return i;
    return 0;
}

inline const StationProfile& stationById(const juce::String& id) noexcept {
    return stationAt(indexOfStation(id));
}

// Keychain keys. Prefixed per station so Lowride and Jet Life never share a password.
// Legacy un-prefixed keys (server_url, api_token, live_*) are treated as the Lowride
// profile so existing installs keep working after this update.
inline constexpr const char* kActiveStationKey = "etb.active_station";

inline juce::String stationKey(const juce::String& id, const char* field) {
    return "etb." + id + "." + field;
}

inline const char* legacyFieldKey(const char* field) {
    if (juce::String(field) == "server_url") return "server_url";
    if (juce::String(field) == "api_token") return "api_token";
    if (juce::String(field) == "live_host") return "live_host";
    if (juce::String(field) == "live_port") return "live_port";
    if (juce::String(field) == "live_mount") return "live_mount";
    if (juce::String(field) == "live_user") return "live_user";
    if (juce::String(field) == "live_password") return "live_password";
    return field;
}

inline juce::String currentStationId() {
    auto id = etb::platform::loadSecret(kActiveStationKey);
    return id.isEmpty() ? juce::String("lowride") : id;
}

inline const StationProfile& currentStation() { return stationById(currentStationId()); }

inline juce::String loadStationField(const juce::String& id, const char* field, const juce::String& def = {}) {
    auto v = etb::platform::loadSecret(stationKey(id, field));
    if (v.isNotEmpty()) return v;
    // Existing Lowride Keychain values stay valid.
    if (id == "lowride") {
        v = etb::platform::loadSecret(legacyFieldKey(field));
        if (v.isNotEmpty()) return v;
    }
    return def;
}

inline void storeStationField(const juce::String& id, const char* field, const juce::String& value) {
    if (value.isEmpty()) return;
    etb::platform::storeSecret(stationKey(id, field), value);
    // Keep legacy keys in sync for Lowride so an older DMG still finds them.
    if (id == "lowride")
        etb::platform::storeSecret(legacyFieldKey(field), value);
}

inline void setActiveStation(const juce::String& id) {
    etb::platform::storeSecret(kActiveStationKey, id);
}
