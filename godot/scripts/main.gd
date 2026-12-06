# The view and controls. Draws the town and handles mouse and keys.
extends Node2D

const SAVE_PATH := "user://town.json"
var ZONE_COLOR := {
	"residential": Color("#f2d16b"), "mixed": Color("#e89a5c"), "commercial": Color("#6aa8d8"),
	"industrial": Color("#8d8fa0"), "farming": Color("#b6d46a"), "mining": Color("#9c7a55"),
}
var INK := Color("#2a2118")

var town := Town.new()
var mode := "build"   # "build", "zone", "road"
var kind := "house"
var zone_idx := 0
var drawing := PackedVector2Array()
var drawing_active := false
var painting := false
var panning := false
var space_down := false
var press_pos := Vector2.ZERO
var moved := false
var hud: Label

func _ready() -> void:
	var cl := CanvasLayer.new()
	add_child(cl)
	hud = Label.new()
	hud.position = Vector2(14, 14)
	hud.add_theme_color_override("font_color", Color("#fbf6e6"))
	hud.add_theme_font_size_override("font_size", 13)
	cl.add_child(hud)

	if FileAccess.file_exists(SAVE_PATH):
		var parsed = JSON.parse_string(FileAccess.get_file_as_string(SAVE_PATH))
		if parsed is Dictionary:
			town.from_dict(parsed)
	if town.buildings.is_empty():
		town.new_town(randi())
	position = get_viewport_rect().size / 2.0 - Iso.to_screen(20, 20)
	queue_redraw()
	refresh_hud()

# ----- input -----
func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.keycode == KEY_SPACE:
		space_down = event.pressed
		return
	if event is InputEventKey and event.pressed and not event.echo:
		_on_key(event)
		return
	if event is InputEventMouseButton:
		_on_mouse_button(event)
	elif event is InputEventMouseMotion:
		_on_mouse_motion(event)

func _on_key(e: InputEventKey) -> void:
	var k := char(e.unicode).to_lower() if e.unicode > 0 else ""
	if k >= "1" and k <= "9":
		var idx := int(k) - 1
		if idx < Town.KIND_ORDER.size():
			mode = "build"
			kind = Town.KIND_ORDER[idx]
	elif k == "z":
		mode = "zone"
	elif k == "t":
		mode = "road"
	elif k == "]":
		zone_idx = (zone_idx + 1) % Town.ZONES.size()
	elif k == "[":
		zone_idx = (zone_idx + Town.ZONES.size() - 1) % Town.ZONES.size()
	elif k == "r":
		var w := to_world_local()
		var i := town.building_at(w.x, w.y)
		if i >= 0:
			town.rotate_building(i)
			changed()
	elif k == "q" or k == "e":
		Iso.rot_steps = posmod(Iso.rot_steps + (1 if k == "e" else -1), 24)
		changed()
	refresh_hud()

func _on_mouse_button(e: InputEventMouseButton) -> void:
	if e.button_index == MOUSE_BUTTON_WHEEL_UP and e.pressed:
		scale = (scale * 1.1).clamp(Vector2(0.5, 0.5), Vector2(2.5, 2.5))
		queue_redraw()
		return
	if e.button_index == MOUSE_BUTTON_WHEEL_DOWN and e.pressed:
		scale = (scale * 0.9).clamp(Vector2(0.5, 0.5), Vector2(2.5, 2.5))
		queue_redraw()
		return
	if e.button_index != MOUSE_BUTTON_LEFT and e.button_index != MOUSE_BUTTON_RIGHT:
		return
	var w := to_world_local()
	if e.pressed:
		press_pos = e.position
		moved = false
		if space_down:
			panning = true
		elif mode == "zone":
			painting = true
			paint(w, e.button_index == MOUSE_BUTTON_RIGHT)
		elif mode == "road" and e.button_index == MOUSE_BUTTON_LEFT:
			drawing = PackedVector2Array([w])
			drawing_active = true
	else:
		if drawing_active:
			drawing_active = false
			town.add_road(drawing)
			drawing = PackedVector2Array()
			changed()
		elif painting:
			painting = false
			changed()
		elif panning:
			panning = false
		elif not moved:
			if e.button_index == MOUSE_BUTTON_RIGHT:
				remove_at(w)
			elif mode == "build":
				place_at(w)
	refresh_hud()

func _on_mouse_motion(e: InputEventMouseMotion) -> void:
	var w := to_world_local()
	if Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT) or Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT):
		if e.position.distance_to(press_pos) > 5.0:
			moved = true
	if panning or (moved and mode == "build" and not drawing_active and not painting):
		position += e.relative
	elif drawing_active:
		if drawing.is_empty() or drawing[drawing.size() - 1].distance_to(w) >= 0.35:
			drawing.append(w)
	elif painting:
		paint(w, Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT))
	queue_redraw()
	refresh_hud()

# Mouse position in town space (screen pixels, rotation undone).
func to_world_local() -> Vector2:
	return Iso.to_world(get_local_mouse_position())

func place_at(w: Vector2) -> void:
	var err := town.can_place(w.x, w.y, kind)
	if err != "":
		town.note(err)
	else:
		town.place(w.x, w.y, kind)
	changed()

func remove_at(w: Vector2) -> void:
	var i := town.building_at(w.x, w.y)
	if i >= 0:
		town.remove_building(i)
	elif not town.remove_road_near(w.x, w.y, 0.6):
		town.set_zone(int(floor(w.x)), int(floor(w.y)), "")
	changed()

func paint(w: Vector2, clear: bool) -> void:
	if not Iso.in_map(w.x, w.y):
		return
	var c := int(floor(w.x))
	var r := int(floor(w.y))
	if clear:
		if town.building_at(w.x, w.y) == -1:
			town.set_zone(c, r, "")
	else:
		town.set_zone(c, r, Town.ZONES[zone_idx])
	queue_redraw()

func changed() -> void:
	save_game()
	queue_redraw()
	refresh_hud()

# ----- drawing -----
func _draw() -> void:
	var corners := PackedVector2Array([
		Iso.to_screen(0, 0), Iso.to_screen(Iso.SIZE, 0),
		Iso.to_screen(Iso.SIZE, Iso.SIZE), Iso.to_screen(0, Iso.SIZE),
	])
	draw_colored_polygon(corners, Color("#7fb56a"))

	# Zones: soft washes around each cell.
	for k in town.zones:
		var parts: PackedStringArray = k.split(",")
		var c := int(parts[0])
		var r := int(parts[1])
		var rng := RandomNumberGenerator.new()
		rng.seed = c * 31 + r * 17 + 3
		var pts := PackedVector2Array()
		for i in range(8):
			var a := (float(i) / 8.0) * TAU
			var rr := 0.8 + rng.randf() * 0.3
			pts.append(Iso.to_screen(c + 0.5 + cos(a) * rr, r + 0.5 + sin(a) * rr))
		var col: Color = ZONE_COLOR[town.zones[k]]
		draw_colored_polygon(pts, Color(col, 0.4))

	# Roads: smooth curves, dark edge then light center.
	for road in town.roads:
		var screen := PackedVector2Array()
		for p in road:
			screen.append(Iso.to_screen(p.x, p.y))
		var sm := Iso.smooth(screen)
		draw_polyline(sm, Color("#9c8a66"), 8.0, true)
		draw_polyline(sm, Color("#dccba0"), 5.5, true)
	if drawing_active and drawing.size() > 1:
		var prev := PackedVector2Array()
		for p in drawing:
			prev.append(Iso.to_screen(p.x, p.y))
		draw_polyline(Iso.smooth(prev), Color("#dccba0"), 5.5, true)

	# Buildings, back to front.
	var order := range(town.buildings.size())
	order.sort_custom(func(a, b): return town.buildings[a].u + town.buildings[a].v < town.buildings[b].u + town.buildings[b].v)
	for i in order:
		draw_building(town.buildings[i])

	# Preview under the cursor.
	if mode == "build":
		var w := to_world_local()
		var d: Dictionary = Town.KINDS[kind]
		var ghost := {"u": w.x, "v": w.y, "w": d.w / Iso.CELL_M, "h": d.h / Iso.CELL_M, "rot": 0, "seed": 42}
		var ok := town.can_place(w.x, w.y, kind) == ""
		var pts := PackedVector2Array()
		for p in town.footprint(ghost):
			pts.append(Iso.to_screen(p.x, p.y))
		var tint := Color("#ffffff") if ok else Color("#ff5555")
		draw_colored_polygon(pts, Color(tint, 0.3))
		pts.append(pts[0])
		draw_polyline(pts, tint, 2.0, true)

func draw_building(b: Dictionary) -> void:
	var d: Dictionary = Town.KINDS[b.kind]
	var base := PackedVector2Array()
	for p in town.footprint(b):
		base.append(Iso.to_screen(p.x, p.y))
	var n := base.size()
	var cx := 0.0
	var cy := 0.0
	for p in base:
		cx += p.x
		cy += p.y
	cx /= n
	cy /= n
	var h: float = d.height
	var top := PackedVector2Array()
	for p in base:
		top.append(p + Vector2(0, -h))

	# Shadow.
	var shadow := PackedVector2Array()
	for p in base:
		shadow.append(p + Vector2(5, 3))
	draw_colored_polygon(shadow, Color(0, 0, 0, 0.2))

	# Walls facing the viewer.
	for i in range(n):
		var j := (i + 1) % n
		var my := (base[i].y + base[j].y) / 2.0
		if my < cy:
			continue
		var mx := (base[i].x + base[j].x) / 2.0
		var col: Color = d.wall_dark if mx < cx else d.wall
		draw_colored_polygon(PackedVector2Array([top[i], top[j], base[j], base[i]]), col)
		draw_line(base[i], base[j], INK, 1.5, true)

	# Roof and outline.
	draw_colored_polygon(top, d.roof)
	var outline := top.duplicate()
	outline.append(top[0])
	draw_polyline(outline, INK, 1.5, true)

	# Ridge along the long side.
	var a := deg_to_rad(b.rot)
	var long: bool = b.w >= b.h
	var half: float = (b.w if long else b.h) * 0.3
	var dir := Vector2(cos(a), sin(a)) if long else Vector2(-sin(a), cos(a))
	var s1 := Iso.to_screen(b.u - dir.x * half, b.v - dir.y * half) + Vector2(0, -h)
	var s2 := Iso.to_screen(b.u + dir.x * half, b.v + dir.y * half) + Vector2(0, -h)
	draw_line(s1, s2, Color(1, 1, 1, 0.35), 2.0, true)

# ----- saving and HUD -----
func save_game() -> void:
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(town.to_dict()))

func refresh_hud() -> void:
	var kind_label: String = Town.KINDS[kind].label
	var mode_label: String = "Zoning" if mode == "zone" else ("Road" if mode == "road" else "Build " + kind_label)
	var keys := []
	for i in range(Town.KIND_ORDER.size()):
		keys.append("%d %s" % [i + 1, Town.KINDS[Town.KIND_ORDER[i]].label])
	var lines := [
		"Mode: %s   Zone brush: %s   Map turn: %d°" % [mode_label, Town.ZONES[zone_idx], posmod(Iso.rot_steps, 24) * 15],
		"Build: " + "  ".join(keys),
		"Z zoning ([ ] change zone, drag to paint)   T road (drag)   R turn building 15°   Q/E turn map 15°",
		"Left click place   Right click remove   Space+drag pan   Wheel zoom",
		"",
	]
	for l in town.log_lines:
		lines.append("• " + l)
	hud.text = "\n".join(lines)

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST:
		save_game()
