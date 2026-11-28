export interface MintEphemeralKeyInput {
  voice: string;
  instructions: string;
}

export interface EphemeralKey {
  key: string;
  model: string;
}

export const mintEphemeralKey = async (_input: MintEphemeralKeyInput): Promise<EphemeralKey> => {
  throw new Error('WS2: mintEphemeralKey is not implemented');
};
