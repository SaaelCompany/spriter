import { ASPECT_PRESETS, resolveCameraPose } from "../engine/camera";
import { useActiveAnimation, usePlaybackPose, useStore } from "../store";

export function CameraPanel() {
  const { state, dispatch } = useStore();
  const anim = useActiveAnimation();
  const posePlayback = usePlaybackPose();
  const cam = state.project.camera;
  const pose = resolveCameraPose(
    state.project,
    posePlayback.animation,
    posePlayback.time,
    posePlayback.useAnimation,
  );
  const isSetup = state.mode === "setup";
  const track = cam.trackTarget;

  const setPose = (patch: Partial<typeof pose>) => {
    dispatch({ type: "SET_CAMERA_POSE", pose: patch });
  };

  return (
    <div className="camera-panel">
      <div className="panel-head tight">
        <h2>Камера</h2>
        <button
          className="chip mini"
          onClick={() => dispatch({ type: "INSERT_CAMERA_KEY" })}
          disabled={state.playMode === "composition"}
        >
          + ключ
        </button>
      </div>

      <label className="field">
        Формат
        <select
          value={cam.aspect in ASPECT_PRESETS ? cam.aspect : "custom"}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "custom") {
              dispatch({
                type: "UPDATE_CAMERA",
                patch: { aspect: "custom" },
              });
            } else {
              dispatch({ type: "SET_ASPECT", aspect: v });
            }
          }}
        >
          {Object.entries(ASPECT_PRESETS).map(([id, p]) => (
            <option key={id} value={id}>
              {p.label}
            </option>
          ))}
          <option value="custom">Свой размер</option>
        </select>
      </label>

      <div className="field-grid">
        <label className="field">
          Ширина
          <input
            type="number"
            min={64}
            value={cam.width}
            onChange={(e) =>
              dispatch({
                type: "UPDATE_CAMERA",
                patch: {
                  width: Math.max(64, Number(e.target.value)),
                  aspect: "custom",
                },
              })
            }
          />
        </label>
        <label className="field">
          Высота
          <input
            type="number"
            min={64}
            value={cam.height}
            onChange={(e) =>
              dispatch({
                type: "UPDATE_CAMERA",
                patch: {
                  height: Math.max(64, Number(e.target.value)),
                  aspect: "custom",
                },
              })
            }
          />
        </label>
        <label className="field">
          X
          <input
            type="number"
            step={1}
            value={Number(pose.x.toFixed(1))}
            onChange={(e) => setPose({ x: Number(e.target.value) })}
          />
        </label>
        <label className="field">
          Y
          <input
            type="number"
            step={1}
            value={Number(pose.y.toFixed(1))}
            onChange={(e) => setPose({ y: Number(e.target.value) })}
          />
        </label>
        <label className="field">
          Угол °
          <input
            type="number"
            step={1}
            value={Number(pose.rotation.toFixed(1))}
            onChange={(e) => setPose({ rotation: Number(e.target.value) })}
          />
        </label>
        <label className="field">
          Зум
          <input
            type="number"
            step={0.05}
            min={0.1}
            max={8}
            value={Number(pose.zoom.toFixed(2))}
            onChange={(e) => setPose({ zoom: Number(e.target.value) })}
          />
        </label>
      </div>

      <div className="panel-section">
        <div className="section-title">Слежение</div>
        <label className="field">
          Цель
          <select
            value={
              track
                ? `${track.kind}:${track.id}`
                : ""
            }
            onChange={(e) => {
              const v = e.target.value;
              if (!v) {
                dispatch({
                  type: "UPDATE_CAMERA",
                  patch: { trackTarget: null },
                });
                return;
              }
              const [kind, id] = v.split(":");
              dispatch({
                type: "UPDATE_CAMERA",
                patch: {
                  trackTarget: {
                    kind: kind as "bone" | "sprite",
                    id,
                  },
                },
              });
            }}
          >
            <option value="">— нет (только ключи) —</option>
            <optgroup label="Кости">
              {state.project.bones.map((b) => (
                <option key={b.id} value={`bone:${b.id}`}>
                  {b.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Спрайты">
              {state.project.sprites.map((s) => (
                <option key={s.id} value={`sprite:${s.id}`}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className="field">
          Смешивание с ключами
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={cam.trackSmoothing}
            onChange={(e) =>
              dispatch({
                type: "UPDATE_CAMERA",
                patch: { trackSmoothing: Number(e.target.value) },
              })
            }
          />
          <span className="muted tiny">
            0 = жёстко за целью · 1 = только ключи
          </span>
        </label>
        <div className="field-grid">
          <label className="field">
            Сдвиг X
            <input
              type="number"
              value={cam.trackOffsetX}
              onChange={(e) =>
                dispatch({
                  type: "UPDATE_CAMERA",
                  patch: { trackOffsetX: Number(e.target.value) },
                })
              }
            />
          </label>
          <label className="field">
            Сдвиг Y
            <input
              type="number"
              value={cam.trackOffsetY}
              onChange={(e) =>
                dispatch({
                  type: "UPDATE_CAMERA",
                  patch: { trackOffsetY: Number(e.target.value) },
                })
              }
            />
          </label>
        </div>
      </div>

      <label className="chk block">
        <input
          type="checkbox"
          checked={state.cameraCrop}
          onChange={() => dispatch({ type: "TOGGLE", key: "cameraCrop" })}
        />
        Обрезка: вне кадра не видно
      </label>
      <p className="muted tiny pad">
        {isSetup
          ? "Скелет: позиция камеры пишется в rest."
          : "Анимация: Auto-Key пишет ключи камеры."}{" "}
        Ключей: {(anim.cameraTrack ?? []).length}
      </p>
    </div>
  );
}
