import type { Session } from '@aguacate/shared';

export interface ExpectedResult {
  diagnosis: string;
  differentials: string[];
  nextSteps: string[];
}

/** The expected result of a station: no stored object, derived from the case snapshot. */
export const expectedResult = (session: Pick<Session, 'caseSnapshot' | 'diagnosisSnapshot'>): ExpectedResult => {
  const { caseSnapshot, diagnosisSnapshot } = session;
  const name = (id: string) => diagnosisSnapshot.find((d) => d.id === id)?.name;
  const primary = name(caseSnapshot.primaryDiagnosisId);
  if (!primary) {
    throw new Error(`primary diagnosis ${caseSnapshot.primaryDiagnosisId} is missing from the snapshot`);
  }
  return {
    diagnosis: primary,
    differentials: caseSnapshot.differentialIds.flatMap((id) => name(id) ?? []),
    nextSteps: caseSnapshot.nextSteps,
  };
};
