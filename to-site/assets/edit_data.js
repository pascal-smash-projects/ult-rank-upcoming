

async function initEditPage() {
    const data = await fetchJson("/data/merged_and_tiered.json");
    const countries = await loadCountries();
    const characters = await fetchJson("/assets/characters.json");
    const overrides = await loadPlayerOverrides();
    const events = applyPlayerOverrides(data.events ?? [], overrides);
    document.getElementById("event-list").append(...events.map(event => buildEventRow(event, countries, characters)));
    // add event button
    document.getElementById("add-event").addEventListener("click", () => {
        const row = buildEventRow(newEvent(), countries, characters);
        row.querySelector(".show-toggle").checked = true;
        row.querySelector("details").open = true;
        document.getElementById("event-list").append(row);
    });
    const scrapedPlayers = new Map((data.events ?? []).flatMap(e => e.players ?? []).map(p => [String(p.startgg_id), p]));
    document.querySelector(".edit-form").addEventListener("submit", async event => {
        event.preventDefault()
        const response = await fetch("/save-edits", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(readForm(scrapedPlayers, characters))
        });
        alert(response.ok ? "Saved" : `Save failed: ${response.status} ${response.statusText}`);
    })
}

async function fetchJson(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`Couldn't load ${url}: ${response.status} ${response.statusText}`);
    return response.json();
}

async function loadCountries() {
    const codes = await fetchJson("https://flagcdn.com/en/codes.json")
    return Object.entries(codes)
        .filter(([code]) => !code.startsWith("us-"))
        .map(([code, name]) => ({ code, name}))
        .sort((a, b) => a.name.localeCompare(b.name));
}

function buildEventRow(event, countries, characters) {
    const row = fromTemplate("event-row-template");
    row.dataset.slug = event.slug;
    row.style.setProperty("--tier", `var(${TIER_COLOUR[event.tier] ?? "--muted"})`);
    row.querySelector(".show-toggle").checked = (TIER_ORDER.includes(event.tier) && event.tier !== "D" && !isPrelocal(event))
    row.querySelector(".tier-pill").textContent = event.tier ?? "-";
    row.querySelector(".name").textContent = [event.tournament, event.event].filter(Boolean).join(" - ");
    const fields = row.querySelector(".event-fields");
    fields.querySelector('[name="tournament"]').value = event.tournament ?? "";
    fields.querySelector('[name="event"]').value = event.event ?? "";
    fields.querySelector('[name="city"]').value = event.city ?? "";
    fields.querySelector('[name="entrants"]').value = event.entrants ?? "";
    fillCountrySelect(countries, fields.querySelector(".country-select"), event.country);
    fillTierSelect(fields, event.tier);
    const limit = MAJOR_TIERS.has(event.tier) ? PLAYER_LIMIT.major : PLAYER_LIMIT.other;
    const players = [...(event.players ?? [])].sort(byRank);
    row.querySelector(".player-list").append(
        ...players.map((p, i) => buildPlayerRow(p, i < limit, countries, characters))
    );
    // add player button
    row.querySelector(".add-player").addEventListener("click", () => {
        const newRow = buildPlayerRow(newPlayer(), true, countries, characters);
        newRow.querySelector("details").open = true;
        row.querySelector(".player-list").append(newRow);
    });
    return row;
}

function buildPlayerRow(player, shown, countries, characters) {
    const row = fromTemplate("player-row-template");
    row.dataset.id = player.startgg_id;
    row.querySelector(".show-toggle").checked = shown;
    row.querySelector(".rank").textContent = player.rank != null ? `#${player.rank}` : "-";
    row.querySelector(".tag").textContent = player.tag;
    const fields = row.querySelector(".player-fields");
    fields.querySelector('[name="tag"]').value = player.tag ?? "";
    fields.querySelector('[name="rank"]').value = player.rank ?? "";
    fillCountrySelect(countries, fields.querySelector(".country-select"), player.country);
    fields.querySelectorAll('[name="main"]').forEach((select, i) => {
        select.replaceChildren(new Option("-", ""), ...characters.map(c => new Option(c.name, c.name)));
        select.value = player.mains?.[i]?.name ?? "";
    });
    const updateSummary = () => updatePlayerSummary(row, characters);
    fields.addEventListener("change", updateSummary);
    updateSummary();
    fields.addEventListener("change", () => { row.dataset.edited = ""; });
    return row;
}

function updatePlayerSummary(row, characters) {
    const country = row.querySelector('.player-fields [name="country"]').value;
    const flag = row.querySelector(".player-summary .player-flag");
    flag.hidden = !country;
    if (country) {
        flag.src = `https://flagcdn.com/${country.toLowerCase()}.svg`;
        flag.alt = country;
    }

    const mainNames = [...row.querySelectorAll('.player-fields [name="main"]')]
        .map(select => select.value)
        .filter(Boolean);
    row.querySelector(".player-summary .mains").replaceChildren(...mainNames.map(name => {
        const icon = document.createElement("img");
        icon.src = characters.find(c => c.name === name)?.icon_url ?? "";
        icon.alt = icon.title = name;
        return icon;
    }));
}

function fillCountrySelect(countries, container, code) {
    const select = container.querySelector('[name="country"]');
    const flag = container.querySelector(".flag");

    select.replaceChildren(
        new Option("-", ""),
        ...countries.map(c => new Option(c.name, c.code.toUpperCase()))
    );
    select.value = code?.toUpperCase() ?? "";

    const updateFlag = () => {
        flag.hidden = !select.value;
        if (select.value) {
            flag.src = `https://flagcdn.com/${select.value.toLowerCase()}.svg`;
            flag.alt = select.value;
        }
    };
    select.addEventListener("change", updateFlag);
    updateFlag();
}

function fillTierSelect(container, tier) {
    const select = container.querySelector('[name="tier"]');
    select.replaceChildren(
        new Option("-", ""),
        ...TIER_ORDER.map(t => new Option(t, t))
    );
    select.value = tier ?? "";
}

function newPlayer() {
    return { startgg_id: `custom-${crypto.randomUUID()}`, tag: "New player" };
}

function newEvent() {
    return { slug: `custom-${crypto.randomUUID()}`, tournament: "New event" };
}

initEditPage();

function readForm(scrapedPlayers, characters) {
    const player_overrides = {};
    const events = {};
    for (const row of document.querySelectorAll(".event-row")) {
        const value = name => row.querySelector(`.event-fields [name="${name}"]`).value;
        events[row.dataset.slug] = {
            shown: row.querySelector(".show-toggle").checked,
            tournament: value("tournament"),
            event: value("event"),
            tier: value("tier") || null,
            country: value("country") || null,
            city: value("city"),
            entrants: Number(value("entrants")) || null,
            players: [...row.querySelectorAll(".player-row")]
                .filter(playerRow => playerRow.querySelector(".show-toggle").checked)
                .map(playerRow => playerRow.dataset.id),
            new_players: [...row.querySelectorAll(".player-row")]
                .filter(playerRow => !scrapedPlayers.has(playerRow.dataset.id))
                .map(playerRow => {
                    const value = name => playerRow.querySelector(`.player-fields [name="${name}"]`).value;
                    return {
                        startgg_id: playerRow.dataset.id,
                        tag: value("tag"),
                        country: value("country") || null,
                        rank: Number(value("rank")) || null,
                        mains: [...playerRow.querySelectorAll('.player-fields [name="main"]')]
                            .map(select => select.value)
                            .filter(Boolean)
                            .map(name => ({ name, icon_url: characters.find(c => c.name === name)?.icon_url })),
                    };
                }),
        };
    }
    for (const row of document.querySelectorAll(".player-row[data-edited]")) {
        const scraped = scrapedPlayers.get(row.dataset.id);
        if (!scraped) continue;
        const value = name => row.querySelector(`.player-fields [name="${name}"]`).value;
        const tag = value("tag");
        const country = value("country") || null;
        const rank = Number(value("rank")) || null;
        const mains = [...row.querySelectorAll('.player-fields [name="main"]')]
            .map(select => select.value)
            .filter(Boolean);

        const override = {};
        if (tag !== (scraped.tag ?? "")) override.tag = tag;
        if (country !== (scraped.country?.toUpperCase() ?? null)) override.country = country;
        if (rank !== (scraped.rank ?? null)) override.rank = rank;
        if (mains.join() !== (scraped.mains ?? []).map(m => m.name).join()) {
            override.mains = mains.map(name => ({ name, icon_url: characters.find(c => c.name === name)?.icon_url }));
        }
        player_overrides[row.dataset.id] = override;
    }
    return { events, player_overrides };
}