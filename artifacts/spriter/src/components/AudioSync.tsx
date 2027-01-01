import { useEffect, useRef } from "react";
import { TimelineAudioPlayer } from "../engine/audio";
import { useActiveAnimation, useStore } from "../store";

/** Keeps Web Audio playback locked to transport play/pause, seeks, and loops. */
export function AudioSync() {
  const { state } = useStore();
  const anim = useActiveAnimation();
  const playerRef = useRef(new TimelineAudioPlayer());
  const lastTimeRef = useRef(state.time);
  const syncKey = [
    state.playMode,
    state.project.activeAnimationId,
    state.project.activeCompositionId,
    anim.audioClips?.length ?? 0,
    state.project.compositions.find(
      (c) => c.id === state.project.activeCompositionId,
    )?.audioClips?.length ?? 0,
    state.project.audioAssets.length,
  ].join(":");

  useEffect(() => {
    const player = playerRef.current;
    return () => {
      void player.stop();
    };
  }, []);

  useEffect(() => {
    const player = playerRef.current;
    if (!state.playing) {
      void player.stop();
      lastTimeRef.current = state.time;
      return;
    }
    void player.start(state.project, state.playMode, anim, state.time);
    lastTimeRef.current = state.time;
    // Restart only when play starts or the scheduled audio graph changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.playing, syncKey]);

  useEffect(() => {
    if (!state.playing) {
      lastTimeRef.current = state.time;
      return;
    }
    const prev = lastTimeRef.current;
    const delta = state.time - prev;
    lastTimeRef.current = state.time;
    // Loop wrap or intentional scrub while playing
    if (delta < -80 || delta > 280) {
      void playerRef.current.start(
        state.project,
        state.playMode,
        anim,
        state.time,
      );
    }
  }, [state.time, state.playing, state.playMode, state.project, anim]);

  return null;
}
