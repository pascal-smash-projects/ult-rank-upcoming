from fastapi import FastAPI, Request
from fastapi.templating import Jinja2Templates
from fastapi.staticfiles import StaticFiles
from pathlib import Path
import json

templates = Jinja2Templates(directory="card_design")

app = FastAPI()
app.mount("/assets", StaticFiles(directory="assets"), name="assets")
app.mount("/data", StaticFiles(directory=Path(__file__).parent.parent / "data"), name="data")

@app.get("/")
def home(request: Request):
    return templates.TemplateResponse(request, "index.html")

@app.get("/single-card")
def single_card(request: Request):
    return templates.TemplateResponse(request, "single_card.html")

@app.get("/card-per-event")
def card_per_event(request: Request):
    return templates.TemplateResponse(request, "card_per_event.html")

@app.get("/edit-data")
def edit_data(request: Request):
    return templates.TemplateResponse(request, "edit_data.html")

@app.post("/save-edits")
async def save_edits(request: Request):
    edits = await request.json()

    with open("../data/player_overrides.json") as f:
        overrides = json.load(f)
    for player_id, fields in edits["player_overrides"].items():
        if fields:
            overrides[player_id] = fields
        else:
            overrides.pop(player_id, None)
    with open("../data/player_overrides.json", "w") as f:
        json.dump(overrides, f, indent=2, ensure_ascii=False)

    with open("../data/merged_and_tiered.json") as f:
        events = json.load(f)
    for slug, fields in edits["events"].items():
        shown_ids = set(fields.pop("players"))
        new_players = fields.pop("new_players")
        event = next((e for e in events["events"] if e["slug"] == slug), None)
        if event is None:
            event = {"slug": slug, "players": []}
            events["events"].append(event)
        event.update(fields)
        event["players"] = event.get("players", []) + new_players
        for player in event["players"]:
            player["shown"] = str(player["startgg_id"]) in shown_ids
    with open("../data/merged_and_tiered.json", "w") as f:
        json.dump(events, f, indent=2, ensure_ascii=False)

    return {"ok": True}