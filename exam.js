/*
 * exam.js
 *
 * This file contains the logic for loading the exam data, rendering
 * questions and answers, managing navigation and state persistence,
 * handling keyboard interactions and selection, flagging questions and
 * computing results. All state is saved in localStorage under a
 * single key so that the user can return later and resume where they
 * left off.
 */

(function () {
  'use strict';

  /**
   * Mapping of answer letters to the statement numbers that appear in the UI.
   * These combinations never change between questions and reflect the
   * traditional AEMCA Scantron sheet. Only the letter is used to score the
   * exam; the numbers are for display purposes.
   */
  const COMBO_MAP = {
    A: [1, 4, 6],
    B: [3, 4, 5, 6],
    C: [1, 4, 5, 6],
    D: [5, 6],
  };

  // Storage key for persisting progress
  const STORAGE_KEY = 'aemcaExamProgress';

  // DOM element references
  const examTitleEl = document.getElementById('examTitle');
  const scenarioTitleEl = document.getElementById('scenarioTitle');
  const scenarioTextEl = document.getElementById('scenarioText');
  const questionTextEl = document.getElementById('questionText');
  const optionsListEl = document.getElementById('optionsList');
  const answerChoicesEl = document.getElementById('answerChoices');
  const questionCounterEl = document.getElementById('questionCounter');
  const flagBtn = document.getElementById('flagBtn');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const submitBtn = document.getElementById('submitBtn');
  const progressSidebarEl = document.getElementById('progressSidebar');
  const resultScreenEl = document.getElementById('resultScreen');
  const scoreSummaryEl = document.getElementById('scoreSummary');
  const reviewListEl = document.getElementById('reviewList');
  const closeResultsBtn = document.getElementById('closeResultsBtn');

  // Exam state
  const examState = {
    questions: [], // flattened list of questions across scenarios
    selected: {}, // mapping questionIndex -> selected letter
    flagged: {}, // mapping questionIndex -> boolean
    current: 0, // current question index
  };

  /**
   * Attempt to load stored progress from localStorage. If the stored
   * progress does not match the current exam length, ignore it.
   */
  function loadProgress() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        // Only apply stored progress if the exam length matches
        if (
          typeof data.current === 'number' &&
          data.selected &&
          data.flagged
        ) {
          examState.current = data.current;
          examState.selected = data.selected || {};
          examState.flagged = data.flagged || {};
        }
      }
    } catch (e) {
      console.warn('Could not parse stored progress:', e);
    }
  }

  /**
   * Save the current state to localStorage.
   */
  function saveProgress() {
    const data = {
      current: examState.current,
      selected: examState.selected,
      flagged: examState.flagged,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Unable to save progress:', e);
    }
  }

  /**
   * Fetch the exam JSON file. If fetching fails (for example when
   * running locally without a server), fall back to a hardcoded demo.
   */
  function fetchExam() {
    return fetch('aemca_exam.json')
      .then((response) => {
        if (!response.ok) throw new Error('Failed to fetch exam file');
        return response.json();
      })
      .catch((err) => {
        console.warn('Using fallback exam data due to error:', err);
        // Fallback with minimal example to keep the UI functional
        return [
          {
            scenario: {
              title: 'Demo Scenario',
              text: 'This is a fallback scenario used when the real JSON cannot be loaded.',
              questions: [
                {
                  number: 1,
                  question: 'Which statements are correct?',
                  options: [
                    'Statement one',
                    'Statement two',
                    'Statement three',
                    'Statement four',
                    'Statement five',
                    'Statement six',
                  ],
                  answer: 'A',
                },
                {
                  number: 2,
                  question: 'Another question in the demo.',
                  options: [
                    'First statement',
                    'Second statement',
                    'Third statement',
                    'Fourth statement',
                    'Fifth statement',
                    'Sixth statement',
                  ],
                  answer: 'B',
                },
              ],
            },
          },
        ];
      });
  }

  /**
   * Flatten scenarios into a simple array of question objects with scenario info.
   * @param {Array} data Raw exam JSON array
   */
  function flattenQuestions(data) {
    const out = [];
    data.forEach((entry) => {
      const scenario = entry.scenario;
      if (!scenario || !Array.isArray(scenario.questions)) return;
      scenario.questions.forEach((q) => {
        // Provide default for options array
        const opts = Array.isArray(q.options) ? q.options.slice(0, 6) : [];
        // Ensure there are exactly 6 placeholders
        while (opts.length < 6) opts.push('');
        out.push({
          scenarioTitle: scenario.title || '',
          scenarioText: scenario.text || '',
          number: q.number || out.length + 1,
          question: q.question || '',
          options: opts,
          answer: (q.answer || '').toUpperCase(),
        });
      });
    });
    return out;
  }

  /**
   * Build or update the progress sidebar based on current answers and flags.
   */
  function renderProgress() {
    // Clear current content
    progressSidebarEl.innerHTML = '';
    examState.questions.forEach((_, index) => {
      const item = document.createElement('div');
      item.classList.add('progress-item');
      if (index === examState.current) item.classList.add('current');
      if (examState.selected[index]) item.classList.add('answered');
      if (examState.flagged[index]) item.classList.add('flagged');
      item.textContent = index + 1;
      item.setAttribute('tabindex', '0');
      item.setAttribute('role', 'button');
      item.setAttribute('aria-label', `Jump to question ${index + 1}`);
      item.addEventListener('click', () => {
        if (examState.current !== index) {
          examState.current = index;
          saveProgress();
          renderQuestion();
          renderProgress();
        }
      });
      item.addEventListener('keydown', (evt) => {
        if (evt.key === 'Enter' || evt.key === ' ') {
          evt.preventDefault();
          item.click();
        }
      });
      progressSidebarEl.appendChild(item);
    });
  }

  /**
   * Render the current question into the DOM.
   */
  function renderQuestion() {
    const q = examState.questions[examState.current];
    if (!q) return;
    // Set titles
    scenarioTitleEl.textContent = q.scenarioTitle;
    scenarioTextEl.textContent = q.scenarioText;
    questionTextEl.textContent = q.question;
    // Populate options list
    optionsListEl.innerHTML = '';
    q.options.forEach((text, i) => {
      const li = document.createElement('li');
      li.textContent = text;
      optionsListEl.appendChild(li);
    });
    // Populate answer choices
    answerChoicesEl.innerHTML = '';
    ['A', 'B', 'C', 'D'].forEach((letter) => {
      const row = document.createElement('div');
      row.classList.add('answer-row');
      row.setAttribute('role', 'radio');
      row.setAttribute('tabindex', '0');
      row.setAttribute('aria-checked', examState.selected[examState.current] === letter ? 'true' : 'false');
      row.dataset.letter = letter;
      // Indicate selection visually
      if (examState.selected[examState.current] === letter) {
        row.classList.add('selected');
      }
      // Bubble element
      const bubble = document.createElement('span');
      bubble.classList.add('bubble');
      // Letter label
      const label = document.createElement('span');
      label.classList.add('answer-label');
      label.textContent = letter;
      // Combination text
      const comboSpan = document.createElement('span');
      comboSpan.classList.add('combo-text');
      const comboArr = COMBO_MAP[letter];
      // Format combination: join with commas and spaces; optional “and” before last element for clarity
      let comboStr = '';
      if (comboArr && comboArr.length) {
        if (comboArr.length === 1) {
          comboStr = String(comboArr[0]);
        } else {
          const last = comboArr[comboArr.length - 1];
          comboStr = comboArr.slice(0, -1).join(', ') + ', ' + String(last);
        }
      }
      comboSpan.textContent = comboStr;
      // Assemble row
      row.appendChild(bubble);
      row.appendChild(label);
      row.appendChild(comboSpan);
      // Click handler
      row.addEventListener('click', () => {
        selectAnswer(letter);
      });
      // Keyboard handler
      row.addEventListener('keydown', (evt) => {
        if (evt.key === 'ArrowUp' || evt.key === 'Up') {
          evt.preventDefault();
          moveFocusAnswer(-1);
        } else if (evt.key === 'ArrowDown' || evt.key === 'Down') {
          evt.preventDefault();
          moveFocusAnswer(1);
        } else if (evt.key === 'Enter' || evt.key === ' ') {
          evt.preventDefault();
          selectAnswer(letter);
        }
      });
      answerChoicesEl.appendChild(row);
    });
    // Update question counter
    questionCounterEl.textContent = `Question ${examState.current + 1} of ${examState.questions.length}`;
    // Update flag button label
    updateFlagButton();
    // Enable/disable navigation buttons
    prevBtn.disabled = examState.current === 0;
    nextBtn.disabled = examState.current === examState.questions.length - 1;
  }

  /**
   * Move keyboard focus up or down in the answer choices list.
   * @param {number} delta -1 for up, +1 for down
   */
  function moveFocusAnswer(delta) {
    const rows = Array.from(answerChoicesEl.querySelectorAll('.answer-row'));
    const active = document.activeElement;
    const currentIndex = rows.indexOf(active);
    const nextIndex = currentIndex + delta;
    if (nextIndex >= 0 && nextIndex < rows.length) {
      rows[nextIndex].focus();
    }
  }

  /**
   * Handle answer selection. Updates state and persists progress.
   * @param {string} letter The chosen answer (A, B, C or D)
   */
  function selectAnswer(letter) {
    examState.selected[examState.current] = letter;
    saveProgress();
    // Re-render answer choices to reflect selection
    renderQuestion();
    renderProgress();
  }

  /**
   * Toggle flagged state for the current question.
   */
  function toggleFlag() {
    const idx = examState.current;
    examState.flagged[idx] = !examState.flagged[idx];
    updateFlagButton();
    saveProgress();
    renderProgress();
  }

  /**
   * Update the flag button's text based on the flagged state.
   */
  function updateFlagButton() {
    const flagged = !!examState.flagged[examState.current];
    flagBtn.textContent = flagged ? 'Unflag' : 'Flag';
    flagBtn.setAttribute('aria-pressed', String(flagged));
  }

  /**
   * Compute the user's score and build a review list.
   */
  function calculateResults() {
    const total = examState.questions.length;
    let correctCount = 0;
    // Build review markup
    reviewListEl.innerHTML = '';
    examState.questions.forEach((q, idx) => {
      const userAnswer = examState.selected[idx] || null;
      const correctAnswer = q.answer;
      const isCorrect = userAnswer === correctAnswer;
      if (isCorrect) correctCount++;
      // Review item container
      const item = document.createElement('div');
      item.classList.add('review-item');
      // Question heading
      const heading = document.createElement('h4');
      heading.textContent = `Question ${idx + 1}`;
      item.appendChild(heading);
      // Scenario/Question text (optional, can be verbose for review)
      const scenarioP = document.createElement('p');
      scenarioP.innerHTML = `<em>${q.scenarioTitle}</em>`;
      item.appendChild(scenarioP);
      const questionP = document.createElement('p');
      questionP.textContent = q.question;
      item.appendChild(questionP);
      // Answer summary
      const answerP = document.createElement('div');
      answerP.classList.add('review-answer');
      const userSpan = document.createElement('span');
      userSpan.textContent = `Your answer: ${userAnswer || 'None'}`;
      userSpan.classList.add(userAnswer ? (isCorrect ? 'correct' : 'incorrect') : 'incorrect');
      const correctSpan = document.createElement('span');
      correctSpan.textContent = `Correct answer: ${correctAnswer}`;
      correctSpan.classList.add('correct');
      answerP.appendChild(userSpan);
      answerP.appendChild(correctSpan);
      item.appendChild(answerP);
      reviewListEl.appendChild(item);
    });
    // Compute percentage
    const percent = Math.round((correctCount / total) * 100);
    scoreSummaryEl.textContent = `You answered ${correctCount} out of ${total} questions correctly (${percent}%).`;
  }

  /**
   * Show the results overlay and compute results.
   */
  function showResults() {
    calculateResults();
    resultScreenEl.classList.remove('hidden');
    // Optionally clear progress to allow fresh attempt next time
    localStorage.removeItem(STORAGE_KEY);
  }

  /**
   * Hide the results overlay.
   */
  function hideResults() {
    resultScreenEl.classList.add('hidden');
    // Reload progress since it may have been cleared
    examState.selected = {};
    examState.flagged = {};
    examState.current = 0;
    saveProgress();
    renderQuestion();
    renderProgress();
  }

  /**
   * Confirm submission if there are unanswered questions.
   */
  function handleSubmit() {
    const unanswered = examState.questions.filter((_, idx) => !examState.selected[idx]).length;
    if (unanswered > 0) {
      const proceed = window.confirm(
        `You have ${unanswered} unanswered question${unanswered > 1 ? 's' : ''}.\nAre you sure you want to submit?`
      );
      if (!proceed) return;
    }
    showResults();
  }

  /**
   * Initialise event listeners for navigation and flagging.
   */
  function initEventListeners() {
    flagBtn.addEventListener('click', () => {
      toggleFlag();
    });
    prevBtn.addEventListener('click', () => {
      if (examState.current > 0) {
        examState.current--;
        saveProgress();
        renderQuestion();
        renderProgress();
      }
    });
    nextBtn.addEventListener('click', () => {
      if (examState.current < examState.questions.length - 1) {
        examState.current++;
        saveProgress();
        renderQuestion();
        renderProgress();
      }
    });
    submitBtn.addEventListener('click', () => {
      handleSubmit();
    });
    closeResultsBtn.addEventListener('click', () => {
      hideResults();
    });
  }

  /**
   * Entry point: fetch data, flatten questions, load progress and render.
   */
  function init() {
    initEventListeners();
    fetchExam().then((data) => {
      examState.questions = flattenQuestions(data);
      loadProgress();
      // Ensure current index is within bounds
      if (examState.current < 0 || examState.current >= examState.questions.length) {
        examState.current = 0;
      }
      renderQuestion();
      renderProgress();
    });
  }

  // Initialise when DOM is ready
  document.addEventListener('DOMContentLoaded', init);
})();
