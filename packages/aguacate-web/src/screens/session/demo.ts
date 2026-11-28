// TODO: remove stub
// Scripted content for the live session until WS2 (voice) and WS3 (case data) land.
import type { Block } from '@aguacate/shared';

export interface DemoLine {
  at: number;
  speaker: 'student' | 'patient';
  text: string;
}

export interface DemoScript {
  station: string;
  task: string;
  hint: string;
  transcript: DemoLine[];
  partial: string;
  patientLines: string[];
}

export const DEMO_SCRIPTS: Record<Block, DemoScript> = {
  urology: {
    station: 'Station 3',
    task: 'Take a focused history from the patient. Close by explaining the likely problem and the next steps.',
    hint: 'Ask about all medication, and about alcohol, smoking and drugs. Then quantify the problem with the IIEF-5.',
    transcript: [
      { at: 4, speaker: 'student', text: "Good afternoon, I'm Alex, a medical student. Could you tell me your full name and date of birth?" },
      { at: 11, speaker: 'patient', text: "Thomas Berger, second of June, sixty-six. It's a bit of a delicate matter, I'm afraid." },
      { at: 23, speaker: 'student', text: 'Take your time. What we talk about stays in this room. What brings you in?' },
      { at: 32, speaker: 'patient', text: "Things in the bedroom don't work like they used to. With my wife, I mean." },
      { at: 51, speaker: 'student', text: 'How long has this been going on, and how has it changed?' },
      { at: 58, speaker: 'patient', text: "About a year. Slowly worse. Now it's mostly not firm enough, or it goes away too soon." },
      { at: 79, speaker: 'student', text: 'Do you still wake up with erections in the morning or at night?' },
      { at: 87, speaker: 'patient', text: 'Hardly ever now. That used to be normal.' },
    ],
    partial: 'Do you take any regular medication',
    patientLines: [
      'Tablets for the blood pressure, a beta blocker. And since April something for the prostate, from the urologist.',
      "I smoke, about fifteen a day. And two or three beers in the evening, if I'm honest.",
      "It's not that I don't want to. But it worries me. And my wife thinks it's her fault.",
    ],
  },
  emergency: {
    station: 'Station 1',
    task: 'Take a focused history from the patient. Close by explaining the likely problem and the next steps.',
    hint: 'Characterise the chest pain: onset, exertion, radiation. Then ask about risk factors, including smoking.',
    transcript: [
      { at: 5, speaker: 'student', text: "Hello, I'm Alex, a medical student. Can you tell me your name and date of birth?" },
      { at: 12, speaker: 'patient', text: "Karl Huber, fourth of March, sixty-four. Honestly, it's probably nothing. My wife made me come." },
      { at: 26, speaker: 'student', text: 'I am glad you came. What has been bothering you?' },
      { at: 33, speaker: 'patient', text: 'A tightness in the chest. On the stairs, mostly. Since Tuesday.' },
      { at: 49, speaker: 'student', text: 'Does the tightness go anywhere else?' },
      { at: 55, speaker: 'patient', text: 'Sometimes into the left arm. I blame the steering wheel.' },
    ],
    partial: 'Do you take any tablets',
    patientLines: [
      'Blood pressure tablets. I forget them quite often, to be honest.',
      "Twenty a day, for thirty years. I'm very good at it.",
      'It goes away when I stand still for a minute. Then it is fine again.',
    ],
  },
};
