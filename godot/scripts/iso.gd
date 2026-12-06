# Isometric projection and map rotation.
# The town is SIZE x SIZE cells. One cell is CELL_M meters.
# Map rotation turns the town itself in 15 degree steps (0-23).
class_name Iso
extends RefCounted

const SIZE := 40.0
const CELL_M := 5.0
const TILE_W := 64.0
const TILE_H := 32.0

static var rot_steps := 0

static func angle() -> float:
	return rot_steps * PI / 12.0

# Town position (cells) -> screen pixels.
static func to_screen(u: float, v: float) -> Vector2:
	var a := angle()
	var c := SIZE / 2.0
	var du := u - c
	var dv := v - c
	var u2 := du * cos(a) - dv * sin(a) + c
	var v2 := du * sin(a) + dv * cos(a) + c
	return Vector2((u2 - v2) * TILE_W / 2.0, (u2 + v2) * TILE_H / 2.0)

# Screen pixels -> town position (cells), undoing the map rotation.
static func to_world(p: Vector2) -> Vector2:
	var a := angle()
	var c := SIZE / 2.0
	var pa := p.x / (TILE_W / 2.0)
	var q := p.y / (TILE_H / 2.0)
	var u2 := (pa + q) / 2.0
	var v2 := (q - pa) / 2.0
	var du := u2 - c
	var dv := v2 - c
	return Vector2(du * cos(a) + dv * sin(a) + c, -du * sin(a) + dv * cos(a) + c)

static func in_map(u: float, v: float) -> bool:
	return u >= 0 and v >= 0 and u < SIZE and v < SIZE

# Smooth curve through points (Catmull-Rom). Used for organic roads.
static func smooth(pts: PackedVector2Array) -> PackedVector2Array:
	var out := PackedVector2Array()
	if pts.size() < 3:
		return pts
	for i in range(pts.size() - 1):
		var p0 := pts[maxi(i - 1, 0)]
		var p1 := pts[i]
		var p2 := pts[i + 1]
		var p3 := pts[mini(i + 2, pts.size() - 1)]
		for s in range(4):
			var t := s / 4.0
			out.append(0.5 * (2.0 * p1 + (-p0 + p2) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t * t * t))
	out.append(pts[pts.size() - 1])
	return out
