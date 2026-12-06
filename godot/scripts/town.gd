# Town rules and data: zoning, roads, buildings. No drawing here.
class_name Town
extends RefCounted

const ZONES := ["residential", "mixed", "commercial", "industrial", "farming", "mining"]
const KIND_ORDER := ["house", "mixed", "shop", "workshop", "farm", "woodcutter", "sawmill", "mine", "townhall"]

static var KINDS := {
	"house": {"label": "House", "zone": "residential", "w": 7.0, "h": 6.0, "height": 14, "wall": Color("#f1e3c4"), "wall_dark": Color("#d3c19c"), "roof": Color("#a8553e")},
	"mixed": {"label": "Shop & flat", "zone": "mixed", "w": 13.0, "h": 9.0, "height": 26, "wall": Color("#e9d2a6"), "wall_dark": Color("#c7ae7e"), "roof": Color("#7a4a33")},
	"shop": {"label": "Shop", "zone": "commercial", "w": 12.0, "h": 10.0, "height": 22, "wall": Color("#dfe6e0"), "wall_dark": Color("#b5c0b8"), "roof": Color("#3f6a86")},
	"workshop": {"label": "Workshop", "zone": "industrial", "w": 18.0, "h": 12.0, "height": 18, "wall": Color("#c9c2b8"), "wall_dark": Color("#a39c92"), "roof": Color("#5b5f66")},
	"farm": {"label": "Farm", "zone": "farming", "w": 30.0, "h": 22.0, "height": 12, "wall": Color("#f4ecd8"), "wall_dark": Color("#d8cdb0"), "roof": Color("#9b6a3a")},
	"woodcutter": {"label": "Wood cutter", "zone": "mining", "w": 10.0, "h": 8.0, "height": 10, "wall": Color("#b08a5c"), "wall_dark": Color("#8a6a43"), "roof": Color("#5d4a33")},
	"sawmill": {"label": "Sawmill", "zone": "mining", "w": 24.0, "h": 14.0, "height": 16, "wall": Color("#c2a06f"), "wall_dark": Color("#96794d"), "roof": Color("#4d3d2a")},
	"mine": {"label": "Iron mine", "zone": "mining", "w": 20.0, "h": 16.0, "height": 14, "wall": Color("#7d7770"), "wall_dark": Color("#5b5651"), "roof": Color("#3d3a37")},
	"townhall": {"label": "Town hall", "zone": "any", "w": 28.0, "h": 18.0, "height": 36, "wall": Color("#f7f0dc"), "wall_dark": Color("#d9cfb1"), "roof": Color("#8c3b2e")},
}

var zones := {}      # "c,r" -> zone name
var roads: Array = []  # each road is a PackedVector2Array of cell positions
var buildings: Array = []  # each is a Dictionary: u, v, w, h, rot, kind, seed, name
var rng := RandomNumberGenerator.new()
var log_lines: Array = []

static func key(c: int, r: int) -> String:
	return "%d,%d" % [c, r]

func zone_at(u: float, v: float) -> String:
	return zones.get(key(int(floor(u)), int(floor(v))), "")

func set_zone(c: int, r: int, z: String) -> void:
	var k := key(c, r)
	if z == "":
		zones.erase(k)
	else:
		zones[k] = z

func note(msg: String) -> void:
	log_lines.push_front(msg)
	if log_lines.size() > 6:
		log_lines.resize(6)

# Returns "" if placement is allowed, otherwise the reason.
func can_place(u: float, v: float, kind: String) -> String:
	if not Iso.in_map(u, v):
		return "Outside the map"
	var d: Dictionary = KINDS[kind]
	if kind == "townhall":
		for b in buildings:
			if b.kind == "townhall":
				return "The town hall already exists"
	else:
		var z := zone_at(u, v)
		if z == "":
			return "Zone this land first"
		if z != d.zone:
			return "%s needs %s zoning" % [d.label, d.zone]
	var r := maxf(d.w, d.h) / Iso.CELL_M / 2.0
	for b in buildings:
		var rb := maxf(b.w, b.h) / 2.0
		if Vector2(b.u, b.v).distance_to(Vector2(u, v)) < (r + rb) * 0.9:
			return "Too close to another building"
	if road_dist(u, v) < r + 0.3:
		return "Too close to a road"
	return ""

func place(u: float, v: float, kind: String) -> bool:
	if can_place(u, v, kind) != "":
		return false
	var d: Dictionary = KINDS[kind]
	var b := {
		"u": u, "v": v,
		"w": d.w / Iso.CELL_M * rng.randf_range(0.85, 1.15),
		"h": d.h / Iso.CELL_M * rng.randf_range(0.85, 1.15),
		"rot": 0, "kind": kind,
		"seed": rng.randi(),
		"name": d.label,
	}
	buildings.append(b)
	note("%s built." % d.label)
	return true

# Index of the building under a town position, or -1. Top-most first.
func building_at(u: float, v: float) -> int:
	for i in range(buildings.size() - 1, -1, -1):
		var b: Dictionary = buildings[i]
		var a := -deg_to_rad(b.rot)
		var du: float = u - b.u
		var dv: float = v - b.v
		var lu := du * cos(a) - dv * sin(a)
		var lv := du * sin(a) + dv * cos(a)
		if absf(lu) <= b.w / 2.0 + 0.2 and absf(lv) <= b.h / 2.0 + 0.2:
			return i
	return -1

func rotate_building(i: int) -> void:
	buildings[i].rot = (buildings[i].rot + 15) % 360

func remove_building(i: int) -> void:
	note("%s removed." % KINDS[buildings[i].kind].label)
	buildings.remove_at(i)

# Hand-drawn footprint: a rectangle turned by rot, with small seeded wobble.
func footprint(b: Dictionary) -> PackedVector2Array:
	var r := RandomNumberGenerator.new()
	r.seed = int(b.seed)
	var a := deg_to_rad(b.rot)
	var hw: float = b.w / 2.0
	var hh: float = b.h / 2.0
	var local := [
		Vector2(-hw, -hh), Vector2(0, -hh - 0.08), Vector2(hw, -hh), Vector2(hw + 0.06, 0),
		Vector2(hw, hh), Vector2(0, hh + 0.06), Vector2(-hw, hh), Vector2(-hw - 0.06, 0),
	]
	var out := PackedVector2Array()
	for p in local:
		var lx: float = p.x + (r.randf() - 0.5) * 0.12
		var ly: float = p.y + (r.randf() - 0.5) * 0.12
		out.append(Vector2(b.u + lx * cos(a) - ly * sin(a), b.v + lx * sin(a) + ly * cos(a)))
	return out

func seg_dist(p: Vector2, a: Vector2, b: Vector2) -> float:
	var ab := b - a
	var len2 := maxf(ab.length_squared(), 0.0001)
	var t := clampf((p - a).dot(ab) / len2, 0.0, 1.0)
	return p.distance_to(a + ab * t)

func road_dist(u: float, v: float) -> float:
	var p := Vector2(u, v)
	var best := INF
	for road in roads:
		for i in range(road.size() - 1):
			best = minf(best, seg_dist(p, road[i], road[i + 1]))
	return best

func add_road(pts: PackedVector2Array) -> bool:
	var clean := PackedVector2Array()
	for p in pts:
		if Iso.in_map(p.x, p.y) and building_at(p.x, p.y) == -1:
			clean.append(p)
	if clean.size() < 2:
		note("A road can't run through a building.")
		return false
	roads.append(clean)
	return true

func remove_road_near(u: float, v: float, tol: float) -> bool:
	var p := Vector2(u, v)
	var best_i := -1
	var best := tol
	for i in range(roads.size()):
		var road: PackedVector2Array = roads[i]
		for j in range(road.size() - 1):
			var d := seg_dist(p, road[j], road[j + 1])
			if d < best:
				best = d
				best_i = i
	if best_i == -1:
		return false
	roads.remove_at(best_i)
	return true

# A starting town: zoning, town hall, curved roads, and a few seed buildings.
func new_town(seed_value: int) -> void:
	rng.seed = seed_value
	var cx := 20
	var cy := 20
	for r in range(40):
		for c in range(40):
			var d := absi(c - cx) + absi(r - cy)
			var z := "residential"
			if d < 8:
				z = "mixed" if rng.randf() < 0.35 else "commercial"
			elif d < 11:
				z = "residential"
			elif c < 9 or c > 30:
				z = "farming"
			elif r > 31:
				z = "mining"
			elif r < 9:
				z = "industrial"
			set_zone(c, r, z)
	place(cx + 0.5, cy + 0.5, "townhall")
	for i in range(4):
		var heading := (float(i) / 4.0) * TAU + rng.randf() * 0.5
		var pos := Vector2(cx + 0.5, cy + 0.5) + Vector2(cos(heading), sin(heading)) * 4.0
		var pts := PackedVector2Array([pos])
		for s in range(70):
			heading += (rng.randf() - 0.5) * 0.22
			pos += Vector2(cos(heading), sin(heading)) * 0.5
			if not Iso.in_map(pos.x, pos.y):
				break
			pts.append(pos)
		if pts.size() > 2:
			roads.append(pts)
	var plan := ["shop", "mixed", "house", "house", "house", "workshop", "farm", "woodcutter"]
	for kind in plan:
		for t in range(2000):
			var u := cx + 0.5 + (rng.randf() - 0.5) * 34.0
			var v := cy + 0.5 + (rng.randf() - 0.5) * 34.0
			if can_place(u, v, kind) == "":
				place(u, v, kind)
				break
	log_lines = ["A new town is founded."]

# ----- save / load -----
func to_dict() -> Dictionary:
	var rd := []
	for road in roads:
		var pts := []
		for p in road:
			pts.append([p.x, p.y])
		rd.append(pts)
	return {"seed": 0, "zones": zones, "roads": rd, "buildings": buildings, "log": log_lines, "rot_steps": Iso.rot_steps}

func from_dict(d: Dictionary) -> void:
	zones = d.get("zones", {})
	roads = []
	for road in d.get("roads", []):
		var pts := PackedVector2Array()
		for p in road:
			pts.append(Vector2(p[0], p[1]))
		roads.append(pts)
	buildings = d.get("buildings", [])
	log_lines = d.get("log", [])
	Iso.rot_steps = int(d.get("rot_steps", 0))
