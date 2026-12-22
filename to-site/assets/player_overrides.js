const OVERRIDES_URL = "/data/player_overrides.json";

async function loadPlayerOverrides() {
    const response = await fetch(OVERRIDES_URL, { cache: "no-store" });
    if (response.status === 404) return {};
    if (!response.ok) throw new Error(`Couldn't load ${OVERRIDES_URL}: ${response.status} ${response.statusText}`);
    return response.json();
}

function applyPlayerOverrides(events, overrides) {
    return events.map(event => ({
        ...event,
        players: (event.players ?? []).map(player => ({ ...player, ...overrides[player.startgg_id] })),
    }));
}
