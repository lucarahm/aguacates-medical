import { useEffect, useRef, useState } from 'react';
import { DirectionalLight, Mesh, SkinnedMesh, VSMShadowMap, WebGLRenderer } from 'three';

import type { Material, Object3D } from 'three';

import type { Mood, SessionPhase, Sex } from '@aguacate/shared';

import { createLookAround } from './camera/lookAround';
import { frameStudentView } from './camera/studentView';
import { createRoboEyes, VISOR_LAYOUTS } from './eyes/roboEyes';
import { createEntrance, entranceDuration } from './patient/entrance';
import { createExit } from './patient/exit';
import { loadPatient } from './patient/loadPatient';
import { loadConsultationRoom } from './room';
import { chairPullIn, studentLookAt } from './room/layout';

import type { PatientModel } from './patient/loadPatient';

export interface PatientSceneProps {
  phase: SessionPhase;
  mood: Mood;
  speaking: 'student' | 'patient' | null;
  onSeated: () => void;
  /** Called once if the room or the patient cannot be loaded or drawn. */
  onError?: () => void;
  /** Mouse look-around from the student's chair, with a spring back to the default view. Default true. */
  lookAround?: boolean;
  /** Called once when the walkout ends and the patient has left the room. */
  onLeft?: () => void;
  /** The patient was insulted and storms out. Read when the walkout starts. Default false. */
  angryExit?: boolean;
}

const disposeMeshes = (scene: Object3D) => {
  scene.traverse((object) => {
    if (object instanceof DirectionalLight) {
      object.shadow.dispose();
    }
    if (object instanceof SkinnedMesh) {
      object.skeleton.dispose();
    }
    if (object instanceof Mesh) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    }
  });
};

export const ConsultationView = ({
  phase,
  mood,
  speaking,
  onSeated,
  onError,
  lookAround = true,
  onLeft,
  angryExit = false,
  model,
  replayKey = 0,
}: PatientSceneProps & { model: PatientModel; replayKey?: number }) => {
  const container = useRef<HTMLDivElement>(null);
  const latest = useRef({ phase, mood, speaking, onSeated, replayKey, lookAround, onLeft, angryExit });
  const [result, setResult] = useState<{ model: PatientModel; status: 'ready' | 'error' }>();
  const status = result?.model === model ? result.status : 'loading';
  const errorRef = useRef(onError);

  useEffect(() => {
    errorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    if (status === 'error') {
      errorRef.current?.();
    }
  }, [status]);

  useEffect(() => {
    latest.current = { phase, mood, speaking, onSeated, replayKey, lookAround, onLeft, angryExit };
  }, [phase, mood, speaking, onSeated, replayKey, lookAround, onLeft, angryExit]);

  useEffect(() => {
    const element = container.current!;
    let active = true;
    let dispose = () => {};

    const start = async () => {
      const [roomResult, patientResult] = await Promise.allSettled([loadConsultationRoom(), loadPatient(model)]);
      if (!active || roomResult.status === 'rejected' || patientResult.status === 'rejected') {
        if (roomResult.status === 'fulfilled') {
          disposeMeshes(roomResult.value.scene);
        }
        if (patientResult.status === 'fulfilled') {
          disposeMeshes(patientResult.value.scene);
        }
        if (active) {
          setResult({ model, status: 'error' });
        }
        return;
      }

      const { scene, camera, setChairOffset } = roomResult.value;
      const patient = patientResult.value;
      scene.add(patient.scene);
      // The visor hangs off the head bone, so the eyes follow every head movement without extra tracking.
      const eyes = createRoboEyes(VISOR_LAYOUTS[model]);
      ([] as Material[]).concat(patient.visor.material).forEach((material) => material.dispose());
      patient.visor.material = eyes.material;
      dispose = () => {
        disposeMeshes(scene);
        eyes.dispose();
      };
      const renderer = new WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = VSMShadowMap;
      element.prepend(renderer.domElement);
      renderer.domElement.style.display = 'block';
      renderer.domElement.setAttribute('aria-label', 'Consultation room with animated patient');

      setChairOffset(-chairPullIn);
      const resize = () => {
        const width = Math.max(1, element.clientWidth);
        const height = Math.max(1, element.clientHeight);
        frameStudentView(camera, width / height);
        renderer.setSize(width, height);
      };
      const observer = new ResizeObserver(resize);
      observer.observe(element);
      resize();

      const look = createLookAround(element);
      const entrance = createEntrance(patient.rig);
      let elapsed = 0;
      let exit: ReturnType<typeof createExit> | undefined;
      let previous = performance.now();
      let previousPhase: SessionPhase | undefined;
      let reportedSeated = false;
      let reportedLeft = false;
      let previousReplay = -1;
      setResult({ model, status: 'ready' });

      renderer.setAnimationLoop((now) => {
        const current = latest.current;
        const dt = Math.max(0, Math.min((now - previous) / 1000, 0.1));
        previous = now;
        if (current.phase !== previousPhase || current.replayKey !== previousReplay) {
          if (current.phase === 'walkout') {
            reportedLeft = false;
            exit = createExit(
              entrance,
              previousPhase === 'entering' ? elapsed : Math.max(elapsed, entranceDuration),
              current.angryExit ? 'angry' : 'calm',
            );
            elapsed = 0;
          } else if (current.phase === 'entering') {
            exit = undefined;
            elapsed = 0;
            reportedSeated = false;
          } else if (current.phase === 'live' || current.phase === 'closing') {
            elapsed = previousPhase === 'walkout' ? entranceDuration : Math.max(elapsed, entranceDuration);
            exit = undefined;
          }
          previousPhase = current.phase;
          previousReplay = current.replayKey;
        }
        const leaving = current.phase === 'walkout' && exit;
        const present =
          current.phase === 'entering' || current.phase === 'live' || current.phase === 'closing' || (leaving && elapsed < leaving.duration);
        patient.scene.visible = Boolean(present);
        if (present) {
          elapsed += dt;
          const pose = (leaving || entrance).sample(elapsed);
          setChairOffset(pose.chairOffsetZ);
          patient.rig.apply(pose);
          eyes.setMood(current.mood);
          eyes.setSpeaking(current.speaking === 'patient');
          eyes.update(dt, now);
        }
        look.setEnabled(current.lookAround);
        look.update(camera, studentLookAt, dt, now);
        renderer.render(scene, camera);
        if (leaving && elapsed >= leaving.duration && !reportedLeft) {
          reportedLeft = true;
          current.onLeft?.();
        }
        if (current.phase === 'entering' && elapsed >= entranceDuration && !reportedSeated) {
          reportedSeated = true;
          current.onSeated();
        }
      });

      dispose = () => {
        renderer.setAnimationLoop(null);
        look.dispose();
        observer.disconnect();
        disposeMeshes(scene);
        eyes.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    };

    void start().catch(() => {
      dispose();
      if (active) {
        setResult({ model, status: 'error' });
      }
    });
    return () => {
      active = false;
      dispose();
    };
  }, [model]);

  return (
    <div ref={container} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#e9e9eb' }}>
      {status !== 'ready' && (
        <p role='status' style={{ textAlign: 'center', paddingTop: '2rem' }}>
          {status === 'loading' ? 'Loading consultation room…' : 'The consultation room could not be displayed.'}
        </p>
      )}
    </div>
  );
};

/** The feminine model for a female patient, otherwise the masculine one. */
export const modelForSex = (sex: Sex | undefined): PatientModel => (sex === 'female' ? 'feminine' : 'masculine');

export const PatientScene = ({ sex, ...props }: PatientSceneProps & { sex?: Sex }) => <ConsultationView {...props} model={modelForSex(sex)} />;
