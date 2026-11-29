/** Guided copy for the authored tutorial puzzles (GDD §9). */
export const TUTORIAL_TIPS: Record<string, string[]> = {
  'tutorial-1': [
    'Tap a die to see where it can roll. Ghost dice show the face that will land on top.',
    'Make two touching dice show 2, then press Plant to grow a flower bed. Planting costs no rolls.',
  ],
  'tutorial-2': [
    'A tree grove needs exactly three connected dice showing 3 — lines, corners, any shape.',
    'Rocks and planted gardens block rolling. Undo is always free.',
  ],
  'tutorial-3': [
    'Gardens that touch can earn harmony: flowers beside water score +15.',
    'When every goal is met, Finish — or keep growing for a higher score. Each unused roll is worth 5.',
  ],
};
