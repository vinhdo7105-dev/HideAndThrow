"""
Hide & Throw - Unreal Engine 5 Editor Auto-Builder Script
Run inside UE5.4 / UE5.5 Editor via: Tools -> Execute Python Script

What this script builds automatically from Shared/arena_layout.json & Shared/game_constants.json:
1. /Game/Materials/M_StylizedClean (just volleyball-inspired clean matte + subtle Fresnel rim)
2. Color Material Instances for floor, crates, concrete walls, pillars, boundary trim, and rocks
3. /Game/Maps/L_ArenaSolo (symmetrical 28m x 28m CS-solo style cover arena)
   - Floor + court lane accent stripes + perimeter walls + trim
   - All 25 cover blocks (low crouch walls, high peek crates, center platform & 4 pillars)
   - 4 corner PlayerStart actors
   - 10 AHTRockPickup C++ actors
   - Clean stylized DirectionalLight, SkyLight, SkyAtmosphere, and locked PostProcessVolume
   - NavMeshBoundsVolume for 4-player AI bot navigation
"""

import json
import os
import sys

try:
    import unreal
except ImportError:
    unreal = None


def hex_to_linear_color(hex_str):
    """Convert #RRGGBB hex string to sRGB-corrected UE LinearColor tuple."""
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0

    def srgb_to_linear(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    lr, lg, lb = srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b)
    if unreal is not None:
        return unreal.LinearColor(lr, lg, lb, 1.0)
    return (lr, lg, lb, 1.0)


def load_shared_json():
    """Load Shared/game_constants.json and Shared/arena_layout.json relative to this script."""
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.abspath(os.path.join(script_dir, "..", ".."))
    shared_dir = os.path.join(project_root, "Shared")

    with open(os.path.join(shared_dir, "game_constants.json"), "r", encoding="utf-8") as f:
        constants = json.load(f)
    with open(os.path.join(shared_dir, "arena_layout.json"), "r", encoding="utf-8") as f:
        arena = json.load(f)
    return constants, arena


def create_master_stylized_material():
    """Create /Game/Materials/M_StylizedClean with clean matte shading + soft Fresnel rim."""
    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    mat_pkg = "/Game/Materials"
    mat_name = "M_StylizedClean"
    mat_path = f"{mat_pkg}/{mat_name}"

    if unreal.EditorAssetLibrary.does_asset_exist(mat_path):
        return unreal.EditorAssetLibrary.load_asset(mat_path)

    unreal.EditorAssetLibrary.make_directory(mat_pkg)
    factory = unreal.MaterialFactoryNew()
    material = asset_tools.create_asset(mat_name, mat_pkg, unreal.Material, factory)

    mel = unreal.MaterialEditingLibrary

    base_color_param = mel.create_material_expression(material, unreal.MaterialExpressionVectorParameter, -420, -140)
    base_color_param.set_editor_property("parameter_name", "BaseColor")
    base_color_param.set_editor_property("default_value", unreal.LinearColor(0.95, 0.88, 0.77, 1.0))

    roughness_param = mel.create_material_expression(material, unreal.MaterialExpressionScalarParameter, -420, 60)
    roughness_param.set_editor_property("parameter_name", "Roughness")
    roughness_param.set_editor_property("default_value", 0.78)

    specular_param = mel.create_material_expression(material, unreal.MaterialExpressionScalarParameter, -420, 160)
    specular_param.set_editor_property("parameter_name", "Specular")
    specular_param.set_editor_property("default_value", 0.14)

    # Subtle Fresnel Rim Light to pop silhouettes off the arena floor
    fresnel = mel.create_material_expression(material, unreal.MaterialExpressionFresnel, -420, 300)
    fresnel.set_editor_property("exponent", 3.5)
    fresnel.set_editor_property("base_reflect_fraction", 0.02)

    rim_strength = mel.create_material_expression(material, unreal.MaterialExpressionScalarParameter, -420, 420)
    rim_strength.set_editor_property("parameter_name", "RimStrength")
    rim_strength.set_editor_property("default_value", 0.14)

    rim_mul = mel.create_material_expression(material, unreal.MaterialExpressionMultiply, -200, 320)
    mel.connect_material_expressions(fresnel, "", rim_mul, "A")
    mel.connect_material_expressions(rim_strength, "", rim_mul, "B")

    emissive_mul = mel.create_material_expression(material, unreal.MaterialExpressionMultiply, -60, 260)
    mel.connect_material_expressions(base_color_param, "", emissive_mul, "A")
    mel.connect_material_expressions(rim_mul, "", emissive_mul, "B")

    mel.connect_material_property(base_color_param, "", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(roughness_param, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.connect_material_property(specular_param, "", unreal.MaterialProperty.MP_SPECULAR)
    mel.connect_material_property(emissive_mul, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)

    mel.recompile_material(material)
    unreal.EditorAssetLibrary.save_asset(mat_path)
    return material


def create_material_instance(master_mat, name, hex_color, roughness=0.78, rim_strength=0.14):
    """Create or update a MaterialInstanceConstant inside /Game/Materials."""
    pkg = "/Game/Materials"
    path = f"{pkg}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mi = unreal.EditorAssetLibrary.load_asset(path)
    else:
        asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
        factory = unreal.MaterialInstanceConstantFactoryNew()
        mi = asset_tools.create_asset(name, pkg, unreal.MaterialInstanceConstant, factory)

    mel = unreal.MaterialEditingLibrary
    mel.set_material_instance_parent(mi, master_mat)
    mel.set_material_instance_vector_parameter_value(mi, "BaseColor", hex_to_linear_color(hex_color))
    mel.set_material_instance_scalar_parameter_value(mi, "Roughness", roughness)
    mel.set_material_instance_scalar_parameter_value(mi, "RimStrength", rim_strength)
    unreal.EditorAssetLibrary.save_asset(path)
    return mi


def spawn_box_actor(label, location_cm, scale_cm_100, material, folder_path):
    """Spawn a StaticMeshActor using UE's 100cm BasicShapes Cube."""
    cube_mesh = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")
    actor = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.StaticMeshActor,
        unreal.Vector(location_cm[0], location_cm[1], location_cm[2]),
        unreal.Rotator(0.0, 0.0, 0.0),
    )
    actor.set_actor_label(label)
    actor.set_folder_path(folder_path)
    smc = actor.static_mesh_component
    smc.set_static_mesh(cube_mesh)
    actor.set_actor_scale3d(unreal.Vector(scale_cm_100[0], scale_cm_100[1], scale_cm_100[2]))
    if material is not None:
        smc.set_material(0, material)
    return actor


def build_arena_level(constants, arena):
    """Generate /Game/Maps/L_ArenaSolo from Shared JSON specs."""
    palette = constants["palette"]
    master_mat = create_master_stylized_material()

    materials = {
        "floorBase": create_material_instance(master_mat, "MI_FloorBase", palette["floorBase"], 0.88, 0.04),
        "floorAccent": create_material_instance(master_mat, "MI_FloorAccent", palette["floorAccent"], 0.88, 0.04),
        "laneLine": create_material_instance(master_mat, "MI_LaneLine", palette["laneLine"], 0.70, 0.10),
        "boundaryWall": create_material_instance(master_mat, "MI_BoundaryWall", palette["boundaryWall"], 0.82, 0.08),
        "boundaryTrim": create_material_instance(master_mat, "MI_BoundaryTrim", palette["boundaryTrim"], 0.65, 0.18),
        "crateWood": create_material_instance(master_mat, "MI_CrateWood", palette["crateWood"], 0.76, 0.16),
        "crateWoodDark": create_material_instance(master_mat, "MI_CrateWoodDark", palette["crateWoodDark"], 0.78, 0.16),
        "coverConcrete": create_material_instance(master_mat, "MI_CoverConcrete", palette["coverConcrete"], 0.82, 0.12),
        "centerPillar": create_material_instance(master_mat, "MI_CenterPillar", palette["centerPillar"], 0.80, 0.14),
        "centerPlatform": create_material_instance(master_mat, "MI_CenterPlatform", palette["centerPlatform"], 0.82, 0.10),
    }

    unreal.EditorAssetLibrary.make_directory("/Game/Maps")
    map_path = f"/Game/Maps/{arena['arenaName']}"
    unreal.EditorLevelLibrary.new_level(map_path)

    # 1. Floor & Tactical Court Markings
    width_m = arena["bounds"]["width"]
    depth_m = arena["bounds"]["depth"]
    wall_h_m = arena["bounds"]["wallHeight"]
    wall_t_m = arena["bounds"]["wallThickness"]

    spawn_box_actor("Floor_Main", (0.0, 0.0, -25.0), (width_m + 2.0, depth_m + 2.0, 0.5), materials["floorBase"], "Arena/Floor")
    spawn_box_actor("Floor_CenterZone", (0.0, 0.0, 0.4), (10.8, 10.8, 0.01), materials["floorAccent"], "Arena/Floor")
    spawn_box_actor("Floor_Line_NS", (0.0, 0.0, 0.8), (0.14, depth_m - 1.2, 0.01), materials["laneLine"], "Arena/Floor")
    spawn_box_actor("Floor_Line_EW", (0.0, 0.0, 0.8), (width_m - 1.2, 0.14, 0.01), materials["laneLine"], "Arena/Floor")

    # 2. Perimeter Boundary Walls + Orange Arcade Trim
    half_w = width_m * 0.5
    half_d = depth_m * 0.5
    wall_specs = [
        ("Wall_North", (0.0, -(half_d + wall_t_m * 0.5) * 100.0, wall_h_m * 50.0), (width_m + wall_t_m * 2.0, wall_t_m, wall_h_m)),
        ("Wall_South", (0.0, (half_d + wall_t_m * 0.5) * 100.0, wall_h_m * 50.0), (width_m + wall_t_m * 2.0, wall_t_m, wall_h_m)),
        ("Wall_West", (-(half_w + wall_t_m * 0.5) * 100.0, 0.0, wall_h_m * 50.0), (wall_t_m, depth_m, wall_h_m)),
        ("Wall_East", ((half_w + wall_t_m * 0.5) * 100.0, 0.0, wall_h_m * 50.0), (wall_t_m, depth_m, wall_h_m)),
    ]
    for label, loc, scale in wall_specs:
        spawn_box_actor(label, loc, scale, materials["boundaryWall"], "Arena/Bounds")
        trim_loc = (loc[0], loc[1], wall_h_m * 100.0 + 12.0)
        trim_scale = (scale[0], scale[1], 0.24)
        spawn_box_actor(f"{label}_Trim", trim_loc, trim_scale, materials["boundaryTrim"], "Arena/Bounds")

    # 3. Cover Objects (CS Solo Crates, Low Crouch Walls, Pillars, Center Step)
    # Coordinate mapping: UE X = json.x * 100, UE Y = json.z * 100, UE Z = json.y * 100
    for obj in arena["coverObjects"]:
        loc_cm = (obj["x"] * 100.0, obj["z"] * 100.0, obj["y"] * 100.0)
        scale = (obj["sx"], obj["sz"], obj["sy"])
        mat = materials.get(obj["material"], materials["coverConcrete"])
        spawn_box_actor(obj["id"], loc_cm, scale, mat, f"Arena/Cover/{obj['coverType']}")

    # 4. Corner PlayerStart Spawns
    for sp in arena["spawns"]:
        ps = unreal.EditorLevelLibrary.spawn_actor_from_class(
            unreal.PlayerStart,
            unreal.Vector(sp["x"] * 100.0, sp["z"] * 100.0, sp["y"] * 100.0 + 100.0),
            unreal.Rotator(0.0, sp["yawDeg"], 0.0),
        )
        ps.set_actor_label(sp["id"])
        ps.set_folder_path("Arena/Spawns")

    # 5. Rock Pickup Spawners (C++ AHTRockPickup)
    rock_pickup_cls = unreal.load_class(None, "/Script/HideAndThrow.HTRockPickup")
    if rock_pickup_cls is not None:
        for pile in arena["rockPiles"]:
            actor = unreal.EditorLevelLibrary.spawn_actor_from_class(
                rock_pickup_cls,
                unreal.Vector(pile["x"] * 100.0, pile["z"] * 100.0, pile["y"] * 100.0),
                unreal.Rotator(0.0, 0.0, 0.0),
            )
            actor.set_actor_label(pile["id"])
            actor.set_folder_path("Arena/RockPiles")
            actor.set_editor_property("RocksGranted", int(pile["rocksGranted"]))
            actor.set_editor_property("bIsCenterPile", bool(pile["isCenter"]))
    else:
        unreal.log_warning("Could not find /Script/HideAndThrow.HTRockPickup. Compile C++ project first, then re-run this script.")

    # 6. Clean Stylized Lighting + Locked Exposure PostProcessVolume
    sun = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.DirectionalLight,
        unreal.Vector(0.0, 0.0, 900.0),
        unreal.Rotator(-50.0, 38.0, 0.0),
    )
    sun.set_actor_label("Sun_StylizedKey")
    sun.set_folder_path("Arena/Lighting")
    sun_comp = sun.light_component
    sun_comp.set_intensity(4.2)
    sun_comp.set_light_color(hex_to_linear_color(palette["sunColor"]))

    sky = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.SkyLight,
        unreal.Vector(0.0, 0.0, 800.0),
        unreal.Rotator(0.0, 0.0, 0.0),
    )
    sky.set_actor_label("SkyLight_Fill")
    sky.set_folder_path("Arena/Lighting")
    sky.light_component.set_editor_property("real_time_capture", True)

    sky_atmo = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.SkyAtmosphere,
        unreal.Vector(0.0, 0.0, 0.0),
        unreal.Rotator(0.0, 0.0, 0.0),
    )
    sky_atmo.set_actor_label("SkyAtmosphere_Clean")
    sky_atmo.set_folder_path("Arena/Lighting")

    ppv = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.PostProcessVolume,
        unreal.Vector(0.0, 0.0, 200.0),
        unreal.Rotator(0.0, 0.0, 0.0),
    )
    ppv.set_actor_label("PPV_StylizedClean")
    ppv.set_folder_path("Arena/Lighting")
    ppv.set_editor_property("unbound", True)
    settings = ppv.get_editor_property("settings")
    settings.set_editor_property("override_motion_blur_amount", True)
    settings.set_editor_property("motion_blur_amount", 0.0)
    settings.set_editor_property("override_auto_exposure_min_brightness", True)
    settings.set_editor_property("auto_exposure_min_brightness", 1.0)
    settings.set_editor_property("override_auto_exposure_max_brightness", True)
    settings.set_editor_property("auto_exposure_max_brightness", 1.0)
    settings.set_editor_property("override_vignette_intensity", True)
    settings.set_editor_property("vignette_intensity", 0.08)
    ppv.set_editor_property("settings", settings)

    # 7. NavMeshBoundsVolume for AI Bot cover navigation
    nav = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.NavMeshBoundsVolume,
        unreal.Vector(0.0, 0.0, 150.0),
        unreal.Rotator(0.0, 0.0, 0.0),
    )
    nav.set_actor_label("NavMeshBounds_ArenaSolo")
    nav.set_folder_path("Arena/AI")
    nav.set_actor_scale3d(unreal.Vector(16.0, 16.0, 4.0))

    unreal.EditorLevelLibrary.save_current_level()
    unreal.log(f"[HideAndThrow] Successfully built stylized arena at {map_path}!")


def main():
    constants, arena = load_shared_json()
    if unreal is None:
        print(
            f"Loaded Shared specs OK: arena={arena['arenaName']}, "
            f"covers={len(arena['coverObjects'])}, spawns={len(arena['spawns'])}, "
            f"rockPiles={len(arena['rockPiles'])}, maxPlayers={constants['match']['maxPlayers']}"
        )
        print("Note: Run this script inside Unreal Engine 5 Editor (Tools -> Execute Python Script) to generate .uasset/.umap files.")
        return 0

    build_arena_level(constants, arena)
    return 0


if __name__ == "__main__":
    sys.exit(main())
