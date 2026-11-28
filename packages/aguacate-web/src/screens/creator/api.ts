import { useCallback, useEffect, useState } from 'react';

import { ApiError, getJson, postJson } from '@/app/api';

import {
  CREATOR_HEADER,
  CreatorBoardSchema,
  DemographicSchema,
  MaskSchema,
  PatientSchema,
  CaseDraftResponseSchema,
  CreatorCaseSchema,
  type CaseDraft,
  type CaseDraftRequest,
  type CreatorBoard,
  type NewDemographic,
  type NewMask,
  type NewPatient,
} from '@aguacate/shared';

const sendJson = async (path: string, method: string, body: unknown, headers: Record<string, string>) => {
  const res = await fetch(`/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  if (!res.ok) {
    throw new ApiError(res.status, await res.text());
  }
  return PatientSchema.parse(await res.json());
};

/** Creator calls carry the student id; the server checks the role on each one. */
export const creatorApi = (studentId: string) => {
  const init = { headers: { [CREATOR_HEADER]: studentId } };
  return {
    board: () => getJson('/creator/board', CreatorBoardSchema, init),
    addDemographic: (body: NewDemographic) => postJson('/creator/demographics', body, DemographicSchema, init),
    addMask: (body: NewMask) => postJson('/creator/masks', body, MaskSchema, init),
    draftCase: (body: CaseDraftRequest) => postJson('/creator/cases/draft', body, CaseDraftResponseSchema, init),
    addCase: (body: CaseDraft) => postJson('/creator/cases', body, CreatorCaseSchema, init),
    addPatient: (body: NewPatient) => postJson('/creator/patients', body, PatientSchema, init),
    updatePatient: (id: string, body: NewPatient) => sendJson(`/creator/patients/${id}`, 'PATCH', body, init.headers),
    removePatient: async (id: string) => {
      const res = await fetch(`/api/creator/patients/${id}`, { method: 'DELETE', headers: init.headers });
      if (!res.ok) {
        throw new ApiError(res.status, await res.text());
      }
    },
  };
};

export type CreatorApi = ReturnType<typeof creatorApi>;

export const useBoard = (api: CreatorApi) => {
  const [board, setBoard] = useState<CreatorBoard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setBoard(await api.board());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [api]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const next = await api.board();
        if (active) {
          setBoard(next);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [api]);

  return { board, error, reload };
};
