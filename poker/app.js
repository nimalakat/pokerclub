(() => {
  'use strict';

  const STORAGE_KEY = 'chek-eto-proigrysh-poker-v2';
  const MAX_PLAYERS = 22;
  const TABLE_SIZE = 11;
  const DEFAULT_LEVEL_SECONDS = 10 * 60;
  const LEVELS = [
    [100, 200], [200, 400], [300, 600], [400, 800], [500, 1000],
    [1000, 2000], [2000, 4000], [3000, 6000], [4000, 8000], [5000, 10000],
    [10000, 15000], [15000, 20000], [20000, 30000], [30000, 40000], [40000, 50000]
  ];
  const POINTS_ONE = [150, 110, 85, 65, 50, 40, 30, 20, 15, 10, 5];
  const POINTS_TWO = [280, 230, 190, 160, 140, 120, 100, 85, 70, 60, 50, 45, 40, 35, 30, 25, 22, 20, 18, 15, 12, 10];

  const STEPS = [];
  LEVELS.forEach((blinds, index) => {
    const level = index + 1;
    STEPS.push({ type: 'level', level, small: blinds[0], big: blinds[1] });
    if (level === 5 || level === 10) STEPS.push({ type: 'break', afterLevel: level });
  });

  const LEVEL_STEP_COUNT = LEVELS.length;
  const DEFAULT_DURATIONS = STEPS.map(() => DEFAULT_LEVEL_SECONDS);
  const HINT_DEFAULT = 'До 11 игроков — один стол. С 12-го игрока автоматически открывается второй стол.';

  const el = {};
  let state;
  let storageOk = true;
  let confirmCallback = null;
  let lastSecond = null;
  let lastClock = null;

  document.addEventListener('DOMContentLoaded', init);

  function $(id) {
    return document.getElementById(id);
  }

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function init() {
    [
      'statPlayers', 'statActive', 'statTables', 'liveClock', 'fullscreenBtn', 'openAdmin',
      'drawerBackdrop', 'adminDrawer', 'closeAdmin', 'quickAddBtn', 'addPlayerForm',
      'playerName', 'addPlayerError', 'addPlayerHint', 'playersCounter', 'addPlayerSubmit',
      'adminPlayerList', 'adminPlayersEmpty', 'undoBtn', 'drawSeatsBtn', 'drawButtonBtn',
      'drawerTimerValue', 'drawerStepValue', 'drawerTimeBtn', 'resetTimerBtn', 'tournamentStatus',
      'finishTournamentBtn', 'newTournamentBtn', 'clearPlayersBtn', 'storageNote',
      'timerCard', 'stepEyebrow', 'timerHeading', 'timerDisplay', 'timerProgress', 'timerBar',
      'timerStatus', 'timerStatusText', 'toggleTimer', 'toggleGlyph', 'toggleLabel',
      'minusMinute', 'plusMinute', 'openTimeDialog', 'levelChip', 'blindsCaption',
      'currentBlinds', 'blindsNote', 'nextStripLabel', 'nextStepValue', 'nextStepMeta',
      'upcomingTitle', 'upcomingList', 'nextStepBtn', 'tablesLayout', 'tablesGrid', 'modeChip',
      'ratingModeChip', 'ratingBody', 'timeDialog', 'timeForm', 'timeMinutes', 'timeSeconds',
      'timeError', 'applyAllLevels', 'timeApplyBtn', 'confirmDialog', 'confirmEyebrow',
      'confirmTitle', 'confirmText', 'confirmActionBtn', 'rulesDialog', 'toasts'
    ].forEach(id => { el[id] = $(id); });

    state = loadState();
    bindEvents();
    renderAll();
    updateClock();
    window.setInterval(tick, 250);
  }

  /* ---------- State ---------- */

  function createDefaultState() {
    return {
      players: [],
      nextId: 1,
      finished: false,
      buttonId: null,
      timer: {
        stepIndex: 0,
        durations: DEFAULT_DURATIONS.slice(),
        remaining: DEFAULT_LEVEL_SECONDS,
        running: false,
        endsAt: null
      },
      history: []
    };
  }

  function snapshotState() {
    const copy = {
      players: state.players.map(player => ({ ...player })),
      nextId: state.nextId,
      finished: state.finished,
      buttonId: state.buttonId,
      timer: {
        stepIndex: state.timer.stepIndex,
        durations: state.timer.durations.slice(),
        remaining: state.timer.remaining,
        running: state.timer.running,
        endsAt: state.timer.endsAt
      }
    };
    return copy;
  }

  function pushHistory() {
    state.history.push(snapshotState());
    if (state.history.length > 25) state.history.shift();
  }

  function loadState() {
    const fresh = createDefaultState();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fresh;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 2) return fresh;

      const players = [];
      const ids = new Set();
      if (Array.isArray(parsed.players)) {
        parsed.players.slice(0, MAX_PLAYERS + 20).forEach(item => {
          if (!item || typeof item.name !== 'string') return;
          const name = cleanName(item.name);
          if (!name || ids.has(String(item.id))) return;
          const id = String(item.id || '');
          if (!id) return;
          ids.add(id);
          let place = Number(item.place);
          place = Number.isInteger(place) && place >= 1 && place <= MAX_PLAYERS ? place : null;
          let seat = Number(item.seat);
          seat = Number.isInteger(seat) && seat >= 1 && seat <= MAX_PLAYERS ? seat : null;
          players.push({ id, name: name.slice(0, 40), seat, place });
        });
      }

      let maxId = 0;
      players.forEach(player => {
        const match = /^p(\d+)$/.exec(player.id);
        if (match) maxId = Math.max(maxId, Number(match[1]));
      });
      let nextId = Math.max(maxId + 1, Number.isInteger(parsed.nextId) ? parsed.nextId : 1, 1);

      const finished = parsed.finished === true && players.length > 0;
      const savedTimer = parsed.timer && typeof parsed.timer === 'object' ? parsed.timer : {};
      const stepIndex = clampInt(savedTimer.stepIndex, 0, STEPS.length - 1, 0);
      const durations = STEPS.map((step, index) => {
        const value = Number(Array.isArray(savedTimer.durations) ? savedTimer.durations[index] : NaN);
        return Number.isFinite(value) && value >= 1 && value <= 35999 ? Math.round(value) : DEFAULT_DURATIONS[index];
      });
      let remaining = Number(savedTimer.remaining);
      remaining = Number.isFinite(remaining) ? Math.round(clamp(remaining, 0, 35999)) : durations[stepIndex];
      let running = savedTimer.running === true && !finished;
      let endsAt = Number.isFinite(Number(savedTimer.endsAt)) ? Number(savedTimer.endsAt) : null;

      if (running) {
        if (!endsAt || endsAt <= Date.now()) {
          running = false;
          endsAt = null;
          remaining = 0;
        } else {
          remaining = Math.max(1, Math.ceil((endsAt - Date.now()) / 1000));
        }
      } else {
        endsAt = null;
      }

      const activeIds = new Set(players.filter(player => !finished && player.place === null).map(player => player.id));
      const buttonId = typeof parsed.buttonId === 'string' && activeIds.has(parsed.buttonId) ? parsed.buttonId : null;

      const restored = {
        players,
        nextId,
        finished,
        buttonId,
        timer: { stepIndex, durations, remaining, running, endsAt },
        history: []
      };
      normalizeRestoredState(restored);
      return restored;
    } catch (error) {
      storageOk = false;
      return fresh;
    }
  }

  function normalizeRestoredState(target) {
    if (target.finished && target.players.length) {
      const missing = target.players.filter(player => player.place === null);
      if (missing.length) {
        const maxPlace = target.players.reduce((max, player) => Math.max(max, player.place || 0), 0);
        missing
          .sort((a, b) => (a.seat || 0) - (b.seat || 0))
          .forEach((player, index) => { player.place = maxPlace + index + 1; });
      }
    }

    const active = target.players.filter(player => !target.finished && player.place === null);
    const capacity = tableCountFor(target.players.length) * TABLE_SIZE;
    const used = new Set();
    active.sort((a, b) => (a.seat || 999) - (b.seat || 999)).forEach(player => {
      let seat = player.seat;
      if (!seat || seat > capacity || used.has(seat)) {
        seat = firstFreeSeat(used, capacity);
      }
      if (seat) {
        player.seat = seat;
        used.add(seat);
      }
    });

    if (!target.players.some(player => player.place === 1) && target.finished) {
      target.finished = false;
      target.players.forEach(player => { player.place = null; });
    }
  }

  function persist() {
    if (!storageOk) return;
    try {
      const data = {
        version: 2,
        players: state.players.map(player => ({ id: player.id, name: player.name, seat: player.seat, place: player.place })),
        nextId: state.nextId,
        finished: state.finished,
        buttonId: state.buttonId,
        timer: {
          stepIndex: state.timer.stepIndex,
          durations: state.timer.durations.slice(),
          remaining: state.timer.remaining,
          running: state.timer.running,
          endsAt: state.timer.endsAt
        }
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      storageOk = false;
      updateStorageNote();
    }
  }

  function updateStorageNote() {
    if (!el.storageNote) return;
    el.storageNote.textContent = storageOk
      ? 'Данные сохраняются в этом браузере.'
      : 'Сохранение недоступно: данные останутся до перезагрузки страницы.';
  }

  /* ---------- Small helpers ---------- */

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function clampInt(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.round(clamp(number, min, max));
  }

  function cleanName(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function formatDuration(totalSeconds) {
    const safe = Math.max(0, Math.round(Number(totalSeconds) || 0));
    const minutes = Math.floor(safe / 60);
    const seconds = safe % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  function tableCountFor(totalPlayers) {
    return totalPlayers > TABLE_SIZE ? 2 : 1;
  }

  function getTableCount() {
    return tableCountFor(state.players.length);
  }

  function isActive(player) {
    return !state.finished && player.place === null;
  }

  function getActivePlayers() {
    return state.players.filter(isActive);
  }

  function getPlacedPlayers() {
    return state.players.filter(player => player.place !== null).sort((a, b) => a.place - b.place);
  }

  function getPointsScheme() {
    return state.players.length > TABLE_SIZE ? POINTS_TWO : POINTS_ONE;
  }

  function pointsForPlace(place) {
    const scheme = getPointsScheme();
    return Number.isInteger(place) && place >= 1 && place <= scheme.length ? scheme[place - 1] : 0;
  }

  function tableOf(player) {
    if (typeof player.seat !== 'number' || player.seat < 1) return 0;
    return Math.floor((player.seat - 1) / TABLE_SIZE) + 1;
  }

  function seatNumber(player) {
    if (typeof player.seat !== 'number' || player.seat < 1) return 0;
    return ((player.seat - 1) % TABLE_SIZE) + 1;
  }

  function firstFreeSeat(used, capacity) {
    for (let seat = 1; seat <= capacity; seat += 1) {
      if (!used.has(seat)) return seat;
    }
    return null;
  }

  function cleanSeatsAfterRosterChange() {
    // Keep active seats inside the current number of tables. Existing active seats are kept when possible.
    const capacity = getTableCount() * TABLE_SIZE;
    const used = new Set();
    const active = getActivePlayers().sort((a, b) => (a.seat || 999) - (b.seat || 999));
    active.forEach(player => {
      if (typeof player.seat !== 'number' || player.seat < 1 || player.seat > capacity || used.has(player.seat)) {
        player.seat = firstFreeSeat(used, capacity);
      }
      if (player.seat) used.add(player.seat);
    });
  }

  function reconcilePlacesAfterRosterChange() {
    if (!state.players.length) {
      state.finished = false;
      state.buttonId = null;
      return;
    }
    if (state.finished) {
      getPlacedPlayers().forEach((player, index) => { player.place = index + 1; });
    } else {
      const placed = state.players.filter(player => player.place !== null).sort((a, b) => b.place - a.place);
      placed.forEach((player, index) => { player.place = state.players.length - index; });
    }
  }

  function cleanSeatsAndPlaces() {
    cleanSeatsAfterRosterChange();
    reconcilePlacesAfterRosterChange();
  }

  /* ---------- Rendering: stats, step info, timer ---------- */

  function renderAll() {
    renderStats();
    renderStepInfo();
    renderTimer();
    renderTables();
    renderRating();
    renderAdmin();
    updateStorageNote();
  }

  function renderStats() {
    const active = getActivePlayers().length;
    const tableCount = getTableCount();
    el.statPlayers.textContent = String(state.players.length);
    el.statActive.textContent = String(state.finished ? 0 : active);
    el.statTables.textContent = String(tableCount);
    el.modeChip.textContent = tableCount === 2 ? 'Два стола · 12 и более игроков' : 'Один стол · до 11 игроков';
    el.ratingModeChip.textContent = tableCount === 2 ? '2 стола' : '1 стол';
  }

  function stepTitle(step) {
    return step.type === 'level' ? `Уровень ${step.level}` : 'Перерыв';
  }

  function stepValue(step) {
    return step.type === 'level' ? `${step.small} / ${step.big}` : 'Перерыв';
  }

  function currentRemainingSeconds() {
    const timer = state.timer;
    if (timer.running && timer.endsAt) {
      return Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
    }
    return Math.max(0, Math.round(timer.remaining));
  }

  function renderStepInfo() {
    const timer = state.timer;
    const step = STEPS[timer.stepIndex];
    const isBreak = step.type === 'break';
    const nextIndex = timer.stepIndex + 1;
    const next = STEPS[nextIndex] || null;

    el.stepEyebrow.textContent = isBreak
      ? `Перерыв · после уровня ${step.afterLevel}`
      : `Уровень ${String(step.level).padStart(2, '0')} из ${LEVEL_STEP_COUNT}`;
    el.timerHeading.textContent = isBreak
      ? `Перерыв после уровня ${step.afterLevel}`
      : `Блайнды ${stepValue(step)}`;
    el.levelChip.textContent = isBreak ? 'Перерыв' : `Уровень ${step.level} из ${LEVEL_STEP_COUNT}`;

    el.blindsCaption.textContent = isBreak ? 'Следующий уровень' : 'Текущие блайнды';
    el.currentBlinds.classList.toggle('is-break', isBreak);
    el.currentBlinds.replaceChildren();
    if (isBreak) {
      el.currentBlinds.append(make('span', '', 'Перерыв'));
      el.blindsNote.textContent = next
        ? `После перерыва — блайнды ${stepValue(next)}`
        : 'После перерыва — финал';
    } else {
      el.currentBlinds.append(make('span', '', String(step.small)), make('i', '', '/'), make('span', '', String(step.big)));
      el.blindsNote.textContent = 'Малый / большой блайнд';
    }

    el.nextStripLabel.textContent = 'Далее';
    if (next) {
      el.nextStepValue.textContent = next.type === 'break' ? `Перерыв после уровня ${next.afterLevel}` : `${stepValue(next)} · уровень ${next.level}`;
      el.nextStepMeta.textContent = formatDuration(timer.durations[nextIndex]);
    } else {
      el.nextStepValue.textContent = 'Финальный уровень';
      el.nextStepMeta.textContent = 'Дальше нет';
    }
    el.nextStepBtn.disabled = !next;
    el.nextStepBtn.setAttribute('aria-label', next ? 'Перейти к следующему уровню' : 'Это последний уровень');

    el.upcomingTitle.textContent = 'После этого';
    el.upcomingList.replaceChildren();
    const following = STEPS.slice(nextIndex, nextIndex + 3);
    if (!following.length) {
      el.upcomingList.append(make('li', 'upcoming-item is-empty', 'Дальше уровней нет'));
    } else {
      following.forEach((item, offset) => {
        const itemIndex = nextIndex + offset;
        const li = make('li', `upcoming-item${item.type === 'break' ? ' is-break' : ''}`);
        li.append(
          make('span', 'upcoming-tag', item.type === 'break' ? 'Перерыв' : `Ур. ${item.level}`),
          make('span', 'upcoming-value', stepValue(item)),
          make('span', 'upcoming-time', formatDuration(timer.durations[itemIndex]))
        );
        el.upcomingList.append(li);
      });
    }

    el.drawerStepValue.textContent = isBreak ? 'Перерыв' : `Уровень ${step.level}`;
  }

  function renderTimer() {
    const timer = state.timer;
    const step = STEPS[timer.stepIndex];
    const isBreak = step.type === 'break';
    const remaining = currentRemainingSeconds();
    const total = Math.max(1, timer.durations[timer.stepIndex]);
    const percent = clamp(Math.round((remaining / total) * 100), 0, 100);
    const expired = remaining <= 0;

    el.timerDisplay.textContent = formatDuration(remaining);
    el.timerBar.style.width = `${percent}%`;
    el.timerProgress.setAttribute('aria-valuenow', String(percent));
    el.timerProgress.setAttribute('aria-label', `Осталось ${percent}% времени шага`);

    el.timerCard.classList.toggle('is-running', timer.running === true);
    el.timerCard.classList.toggle('is-low', remaining <= 60);
    el.timerCard.classList.toggle('is-break', isBreak);

    if (timer.running) {
      el.timerStatusText.textContent = isBreak ? 'Перерыв' : 'Идёт';
    } else if (expired) {
      el.timerStatusText.textContent = 'Время вышло';
    } else {
      el.timerStatusText.textContent = 'Пауза';
    }

    el.toggleGlyph.textContent = timer.running ? '❚❚' : '▶';
    el.toggleLabel.textContent = timer.running ? 'Пауза' : (expired ? 'Заново' : 'Старт');
    el.toggleTimer.setAttribute('aria-label', timer.running ? 'Поставить таймер на паузу' : (expired ? 'Запустить шаг заново' : 'Запустить таймер'));

    el.drawerTimerValue.textContent = formatDuration(remaining);
  }

  function updateClock() {
    const now = new Date();
    const text = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (text !== lastClock) {
      el.liveClock.textContent = text;
      lastClock = text;
    }
  }

  function tick() {
    const timer = state.timer;
    updateClock();
    if (timer.running && timer.endsAt) {
      const msLeft = timer.endsAt - Date.now();
      if (msLeft <= 0) {
        timer.remaining = 0;
        timer.running = false;
        timer.endsAt = null;
        lastSecond = 0;
        persist();
        renderTimer();
        showToast('Время вышло. Нажмите «Далее», чтобы перейти к следующему шагу.');
        return;
      }
      timer.remaining = Math.ceil(msLeft / 1000);
    }
    const remaining = currentRemainingSeconds();
    if (remaining !== lastSecond) {
      if (lastSecond !== null && timer.running && remaining <= 10 && remaining > 0) {
        el.timerDisplay.classList.remove('is-flash');
        void el.timerDisplay.offsetWidth;
        el.timerDisplay.classList.add('is-flash');
      }
      lastSecond = remaining;
      renderTimer();
    }
  }

  /* ---------- Rendering: tables and rating ---------- */

  function renderTables() {
    const tableCount = getTableCount();
    el.tablesGrid.replaceChildren();

    if (!state.players.length) {
      el.tablesLayout.dataset.mode = 'empty';
      el.tablesGrid.dataset.count = '1';
      el.tablesGrid.append(emptyCard(
        'Пока никого нет',
        'Добавьте участников — столы, баттон и рейтинг соберутся автоматически. Регистрация не нужна.',
        'Добавить игрока',
        openDrawerAndFocus
      ));
      return;
    }

    if (state.finished) {
      el.tablesLayout.dataset.mode = 'empty';
      el.tablesGrid.dataset.count = '1';
      const winner = getPlacedPlayers().find(player => player.place === 1);
      const card = make('section', 'card table-card winner-card');
      card.setAttribute('aria-label', 'Итоги турнира');
      const body = make('div', 'table-empty');
      const suits = make('div', 'table-empty-suits');
      suits.setAttribute('aria-hidden', 'true');
      suits.append(make('span', '', '♠'), make('span', '', '♥'));
      const heading = make('h3', '', winner ? `Победитель — ${winner.name}` : 'Турнир завершён');
      const text = make('p', '', winner
        ? `1-е место · ${pointsForPlace(1)} очков. Все места и очки — в рейтинге справа.`
        : 'Турнир завершён.');
      const button = make('button', 'btn btn-primary', 'Новый турнир с этим составом');
      button.type = 'button';
      button.addEventListener('click', requestNewTournament);
      body.append(suits, heading, text, button);
      card.append(body);
      el.tablesGrid.append(card);
      return;
    }

    el.tablesLayout.dataset.mode = tableCount === 2 ? 'two' : 'one';
    el.tablesGrid.dataset.count = String(tableCount);
    const active = getActivePlayers();

    for (let table = 1; table <= tableCount; table += 1) {
      const playersAtTable = active.filter(player => tableOf(player) === table);
      const card = make('section', 'card table-card');
      card.setAttribute('aria-label', `Стол ${table}`);
      const head = make('div', 'table-card-head');
      const titleGroup = make('div', 'table-title-group');
      titleGroup.append(make('h3', 'table-title', `Стол ${table}`));
      if (table === 1) titleGroup.append(make('span', 'table-dealer-tag', 'Стол дилера'));
      const count = make('span', `table-count${playersAtTable.length >= TABLE_SIZE ? ' is-full' : ''}`, `${playersAtTable.length} / ${TABLE_SIZE}`);
      head.append(titleGroup, count);

      const list = make('ol', 'seat-list');
      list.setAttribute('aria-label', `Места за столом ${table}`);
      for (let seatNo = 1; seatNo <= TABLE_SIZE; seatNo += 1) {
        const globalSeat = (table - 1) * TABLE_SIZE + seatNo;
        const player = active.find(item => item.seat === globalSeat);
        if (!player) {
          const row = make('li', 'seat-row is-empty');
          row.append(
            make('span', 'seat-no', String(seatNo)),
            make('span', 'seat-empty-label', 'Свободное место'),
            make('span', 'seat-stack', '', '')
          );
          list.append(row);
          continue;
        }
        const hasButton = state.buttonId === player.id;
        const row = make('li', `seat-row${hasButton ? ' is-btn' : ''}`);
        const name = make('span', 'seat-name');
        name.append(make('span', 'seat-name-text', player.name));
        if (hasButton) name.append(make('span', 'btn-tag', 'BTN'));
        row.append(
          make('span', 'seat-no', String(seatNo)),
          name,
          make('span', 'seat-stack', '', '')
        );
        list.append(row);
      }

      card.append(head, list);
      el.tablesGrid.append(card);
    }
  }

  function emptyCard(headingText, text, buttonText, handler) {
    const card = make('section', 'card table-card');
    const body = make('div', 'table-empty');
    const suits = make('div', 'table-empty-suits');
    suits.setAttribute('aria-hidden', 'true');
    suits.append(make('span', '', '♠'), make('span', '', '♥'));
    body.append(suits, make('h3', '', headingText), make('p', '', text));
    if (buttonText) {
      const button = make('button', 'btn btn-primary', buttonText);
      button.type = 'button';
      button.addEventListener('click', handler);
      body.append(button);
    }
    card.append(body);
    return card;
  }

  function appendPointsPreview(parent) {
    const scheme = getPointsScheme();
    const list = make('ol', 'points-preview');
    list.setAttribute('aria-label', `Очки по местам: ${scheme.length} мест`);
    scheme.forEach((points, index) => {
      const item = make('li', index === scheme.length - 1 ? 'is-accent' : '');
      item.append(make('span', '', `${index + 1}-е место`), make('strong', '', String(points)));
      list.append(item);
    });
    parent.append(list);
  }

  function renderRating() {
    el.ratingBody.replaceChildren();
    const placed = getPlacedPlayers();
    const active = getActivePlayers().sort((a, b) => (a.seat || 999) - (b.seat || 999));
    const scheme = getPointsScheme();

    if (!state.players.length) {
      el.ratingBody.append(
        make('p', 'rating-empty', 'Добавьте игроков — здесь появится рейтинг с очками за места. Пока можно посмотреть схему начисления:')
      );
      appendPointsPreview(el.ratingBody);
      const foot = make('p', 'rating-foot', `Один стол — ${POINTS_ONE.length} мест.`);
      el.ratingBody.append(foot);
      return;
    }

    if (state.finished) {
      const winner = placed.find(player => player.place === 1);
      const banner = make('div', 'finish-banner');
      banner.append(make('p', '', winner ? `Турнир завершён. Победитель — ${winner.name}.` : 'Турнир завершён.'));
      const again = make('button', 'btn btn-outline', 'Новый турнир');
      again.type = 'button';
      again.addEventListener('click', requestNewTournament);
      banner.append(again);
      el.ratingBody.append(banner);
    } else if (!placed.length) {
      el.ratingBody.append(make('p', 'rating-empty', 'Турнир в игре. Очки появятся, когда определятся первые выбывшие.'));
    }

    if (placed.length || active.length) {
      const list = make('ol', 'rating-list');
      placed.forEach(player => {
        const placeClass = player.place <= 3 ? ['', 'is-first', 'is-second', 'is-third'][player.place] : '';
        const row = make('li', `rating-row${placeClass ? ` ${placeClass}` : ''}`);
        row.append(
          make('span', 'rating-place', String(player.place)),
          make('span', 'rating-name', player.name),
          make('span', 'rating-points', String(pointsForPlace(player.place)))
        );
        list.append(row);
      });
      active.forEach(player => {
        const table = tableOf(player);
        const seat = seatNumber(player);
        const isButton = state.buttonId === player.id;
        const row = make('li', 'rating-row');
        row.append(
          make('span', 'rating-place', '•'),
          make('span', 'rating-name', `${player.name}${isButton ? ' · BTN' : ''}`),
          make('span', 'rating-points', table ? `ст. ${table} / ${seat}` : '—')
        );
        list.append(row);
      });
      el.ratingBody.append(list);
    }

    const footText = scheme.length === POINTS_ONE.length
      ? `Схема для ${state.players.length} участников: один стол, ${POINTS_ONE.length} мест. 11-е место — 5 очков.`
      : `Схема для ${state.players.length} участников: два стола, ${POINTS_TWO.length} мест. 11-е место — 50 очков.`;
    el.ratingBody.append(make('p', 'rating-foot', footText));
  }

  /* ---------- Rendering: admin ---------- */

  function renderAdmin() {
    const active = getActivePlayers();
    const placed = getPlacedPlayers();
    const finished = state.finished;
    const full = state.players.length >= MAX_PLAYERS;

    el.playersCounter.textContent = `${state.players.length} / ${MAX_PLAYERS}`;
    el.undoBtn.disabled = state.history.length === 0;

    el.playerName.disabled = finished;
    el.addPlayerSubmit.disabled = finished || full;
    el.playerName.placeholder = finished ? 'Турнир завершён' : (full ? 'Достигнут лимит игроков' : 'Имя и фамилия');
    if (finished) {
      el.addPlayerHint.textContent = 'Турнир завершён. Нажмите «Новый турнир с этим составом», чтобы снова добавлять игроков.';
    } else if (full) {
      el.addPlayerHint.textContent = 'Достигнут максимум: 22 игрока за двумя столами.';
    } else {
      el.addPlayerHint.textContent = HINT_DEFAULT;
    }

    el.adminPlayerList.replaceChildren();
    const ordered = finished
      ? placed.slice()
      : active.slice().sort((a, b) => (a.seat || 999) - (b.seat || 999)).concat(placed.slice().sort((a, b) => b.place - a.place));

    ordered.forEach(player => {
      const isOut = player.place !== null;
      const isWinner = finished && player.place === 1;
      const li = make('li', `admin-player${isOut ? ' is-out' : ''}${isWinner ? ' is-winner' : ''}`);
      li.dataset.playerId = player.id;
      const main = make('div', 'admin-player-main');
      let badgeText = '';
      let metaText = '';
      if (finished) {
        badgeText = String(player.place);
        metaText = `${player.place}-е место · ${pointsForPlace(player.place)} очков`;
      } else if (isOut) {
        badgeText = String(player.place);
        metaText = `Выбыл · ${player.place}-е место · ${pointsForPlace(player.place)} очков`;
      } else {
        badgeText = String(seatNumber(player));
        metaText = `Стол ${tableOf(player)} · место ${seatNumber(player)}`;
      }
      const badge = make('span', 'admin-seat-badge', badgeText);
      const fields = make('div', 'admin-player-fields');
      const input = make('input', 'admin-name-input');
      input.type = 'text';
      input.maxLength = 40;
      input.value = player.name;
      input.setAttribute('aria-label', `Имя игрока: ${player.name}`);
      input.dataset.playerId = player.id;
      const meta = make('span', 'admin-player-meta', metaText);
      if (finished || isOut) {
        meta.append(make('strong', '', ''));
      }
      fields.append(input, meta);
      main.append(badge, fields);

      const actions = make('div', 'admin-player-actions');
      if (!isOut && !finished) {
        const outButton = make('button', 'mini-btn mini-btn-finish', 'Выбыл');
        outButton.type = 'button';
        outButton.dataset.action = 'out';
        outButton.dataset.playerId = player.id;
        if (active.length <= 1) {
          outButton.disabled = true;
          outButton.title = 'Остался последний игрок — завершите турнир.';
        }
        actions.append(outButton);
      }
      const deleteButton = make('button', 'mini-btn', 'Удалить');
      deleteButton.type = 'button';
      deleteButton.dataset.action = 'delete';
      deleteButton.dataset.playerId = player.id;
      deleteButton.setAttribute('aria-label', `Удалить игрока ${player.name}`);
      actions.append(deleteButton);

      li.append(main, actions);
      el.adminPlayerList.append(li);
    });

    el.adminPlayersEmpty.hidden = state.players.length > 0;

    const outCount = placed.length;
    if (!state.players.length) {
      el.tournamentStatus.textContent = 'Участников пока нет. Добавьте игроков, чтобы начать турнир.';
    } else if (finished) {
      const winner = placed.find(player => player.place === 1);
      el.tournamentStatus.textContent = `Турнир завершён. Победитель — ${winner ? winner.name : '—'}. Участников: ${state.players.length}.`;
    } else if (active.length === 1) {
      el.tournamentStatus.textContent = `Идёт турнир. В игре остался один игрок — ${active[0].name}. Завершите турнир, чтобы присвоить 1-е место.`;
    } else {
      el.tournamentStatus.textContent = `Идёт турнир. В игре: ${active.length} из ${state.players.length}. Выбыло: ${outCount}.`;
    }

    el.finishTournamentBtn.textContent = finished ? 'Турнир завершён' : 'Завершить турнир';
    el.finishTournamentBtn.disabled = finished || active.length !== 1;
    el.finishTournamentBtn.title = finished
      ? 'Турнир уже завершён'
      : (active.length === 1 ? 'Присвоить оставшемуся игроку 1-е место' : 'Сначала отметьте выбывших, пока не останется один игрок');
    el.newTournamentBtn.disabled = state.players.length === 0;
    el.clearPlayersBtn.disabled = state.players.length === 0;
  }

  /* ---------- Dialog helpers and toasts ---------- */

  function openModal(dialog) {
    if (!dialog) return;
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }

  function showToast(message, action) {
    if (!el.toasts) return;
    const toast = make('div', 'toast');
    toast.append(make('span', '', message));
    let timeout = null;
    const remove = () => {
      if (!toast.isConnected) return;
      window.clearTimeout(timeout);
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 260);
    };
    if (action && action.label) {
      const button = make('button', '', action.label);
      button.type = 'button';
      button.addEventListener('click', () => {
        remove();
        action.onClick();
      });
      toast.append(button);
    }
    el.toasts.append(toast);
    while (el.toasts.children.length > 3) el.toasts.firstElementChild.remove();
    timeout = window.setTimeout(remove, action ? 7000 : 4200);
  }

  function requestConfirm(options) {
    el.confirmEyebrow.textContent = options.eyebrow || 'Подтверждение';
    el.confirmTitle.textContent = options.title || 'Подтвердите действие';
    el.confirmText.textContent = options.text || '';
    el.confirmActionBtn.textContent = options.actionLabel || 'Подтвердить';
    el.confirmActionBtn.className = `btn ${options.danger ? 'btn-danger-ghost' : 'btn-primary'}`;
    confirmCallback = typeof options.onConfirm === 'function' ? options.onConfirm : null;
    openModal(el.confirmDialog);
  }

  function openDrawerAndFocus() {
    const target = state.finished ? el.closeAdmin : el.playerName;
    openDrawer(target);
    if (!state.finished) {
      window.setTimeout(() => el.playerName.scrollIntoView({ block: 'nearest' }), 80);
    }
  }

  function openDrawer(focusTarget) {
    el.adminDrawer.classList.add('is-open');
    el.drawerBackdrop.classList.add('is-open');
    el.adminDrawer.setAttribute('aria-hidden', 'false');
    el.openAdmin.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    window.setTimeout(() => {
      const target = focusTarget && el.adminDrawer.contains(focusTarget) ? focusTarget : el.closeAdmin;
      if (target && !target.disabled) target.focus();
      else el.closeAdmin.focus();
    }, 60);
  }

  function closeDrawer(returnFocus) {
    if (!el.adminDrawer.classList.contains('is-open')) return;
    el.adminDrawer.classList.remove('is-open');
    el.drawerBackdrop.classList.remove('is-open');
    el.adminDrawer.setAttribute('aria-hidden', 'true');
    el.openAdmin.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    if (returnFocus) el.openAdmin.focus();
  }

  function openTimeDialog() {
    const remaining = currentRemainingSeconds();
    el.timeMinutes.value = String(Math.floor(remaining / 60));
    el.timeSeconds.value = String(remaining % 60);
    el.applyAllLevels.checked = false;
    setTimeError('');
    el.timeMinutes.removeAttribute('aria-invalid');
    el.timeSeconds.removeAttribute('aria-invalid');
    openModal(el.timeDialog);
    window.setTimeout(() => el.timeMinutes.focus(), 30);
  }

  function setTimeError(message) {
    el.timeError.textContent = message;
    el.timeError.hidden = !message;
  }

  function setAddError(message) {
    el.addPlayerError.textContent = message;
    el.addPlayerError.hidden = !message;
    if (message) el.playerName.setAttribute('aria-invalid', 'true');
    else el.playerName.removeAttribute('aria-invalid');
  }

  /* ---------- Roster actions ---------- */

  function nextFreeSeatForActive() {
    const capacity = getTableCount() * TABLE_SIZE;
    const used = new Set(getActivePlayers().map(player => player.seat));
    return firstFreeSeat(used, capacity);
  }

  function addPlayer(rawName) {
    if (state.finished) {
      setAddError('Турнир завершён. Начните новый турнир с этим составом.');
      return false;
    }
    const name = cleanName(rawName);
    if (!name) {
      setAddError('Введите имя участника.');
      el.playerName.focus();
      return false;
    }
    if (state.players.length >= MAX_PLAYERS) {
      setAddError('За двумя столами можно разместить не больше 22 игроков.');
      return false;
    }
    const lower = name.toLocaleLowerCase('ru-RU');
    if (state.players.some(player => player.name.toLocaleLowerCase('ru-RU') === lower)) {
      setAddError('Игрок с таким именем уже есть в составе.');
      el.playerName.focus();
      return false;
    }

    setAddError('');
    pushHistory();
    const previousCount = state.players.length;
    const seat = nextFreeSeatForActive();
    const player = { id: `p${state.nextId}`, name: name.slice(0, 40), seat, place: null };
    state.nextId += 1;
    state.players.push(player);
    cleanSeatsAndPlaces();
    el.playerName.value = '';
    persist();
    renderAll();
    if (previousCount === TABLE_SIZE) showToast('Добавлен 12-й игрок — открыт второй стол.');
    else if (state.buttonId === null && getActivePlayers().length === 1 && !state.finished) {
      state.buttonId = player.id;
      persist();
      renderAll();
    }
    return true;
  }

  function renamePlayer(playerId, rawValue) {
    const player = state.players.find(item => item.id === playerId);
    if (!player) return;
    const name = cleanName(rawValue).slice(0, 40);
    if (!name) {
      showToast('Имя игрока не может быть пустым.');
      renderAdmin();
      return;
    }
    if (name === player.name) return;
    const lower = name.toLocaleLowerCase('ru-RU');
    if (state.players.some(item => item.id !== playerId && item.name.toLocaleLowerCase('ru-RU') === lower)) {
      showToast('Игрок с таким именем уже есть в составе.');
      renderAdmin();
      return;
    }
    pushHistory();
    player.name = name;
    persist();
    renderAll();
  }

  function markPlayerOut(playerId) {
    if (state.finished) return;
    const active = getActivePlayers();
    const player = active.find(item => item.id === playerId);
    if (!player) return;
    if (active.length <= 1) {
      showToast('Остался последний игрок — завершите турнир, чтобы присвоить 1-е место.');
      return;
    }
    pushHistory();
    const place = active.length;
    player.place = place;
    if (state.buttonId === player.id) state.buttonId = null;
    persist();
    renderAll();
    showToast(`${player.name} выбывает: ${place}-е место · ${pointsForPlace(place)} очков.`);
  }

  function requestDeletePlayer(playerId) {
    const player = state.players.find(item => item.id === playerId);
    if (!player) return;
    requestConfirm({
      eyebrow: 'Состав',
      title: 'Удалить участника?',
      text: `«${player.name}» будет удалён из состава и рейтинга. Места выбывших пересчитаются автоматически.`,
      actionLabel: 'Удалить',
      danger: true,
      onConfirm: () => {
        const index = state.players.findIndex(item => item.id === playerId);
        if (index < 0) return;
        pushHistory();
        const wasFinished = state.finished;
        state.players.splice(index, 1);
        if (state.buttonId === playerId) state.buttonId = null;
        if (!state.players.length) {
          state.finished = false;
          state.buttonId = null;
          state.history = [];
        } else {
          if (wasFinished) state.finished = true;
          cleanSeatsAndPlaces();
        }
        persist();
        renderAll();
        showToast(`Участник «${player.name}» удалён.`);
      }
    });
  }

  function undoLast() {
    if (!state.history.length) return;
    const timerSnapshot = snapshotState().timer;
    const snapshot = state.history.pop();
    // Undo returns roster, places, button and finished state; timer keeps running as it was.
    state = {
      ...snapshot,
      timer: timerSnapshot,
      history: state.history
    };
    cleanSeatsAndPlaces();
    persist();
    renderAll();
    showToast('Предыдущее действие отменено.');
  }

  function drawSeats() {
    const active = getActivePlayers();
    if (active.length < 2) {
      showToast('Для жеребьёвки мест нужно хотя бы два игрока в игре.');
      return;
    }
    pushHistory();
    const pile = active.slice();
    for (let i = pile.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pile[i], pile[j]] = [pile[j], pile[i]];
    }
    const capacity = getTableCount() * TABLE_SIZE;
    const freeSeats = [];
    for (let seat = 1; seat <= capacity; seat += 1) freeSeats.push(seat);
    for (let i = freeSeats.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [freeSeats[i], freeSeats[j]] = [freeSeats[j], freeSeats[i]];
    }
    pile.forEach((player, index) => { player.seat = freeSeats[index]; });
    persist();
    renderAll();
    showToast('Места за столами перемешаны.');
  }

  function drawButton() {
    const active = getActivePlayers();
    if (!active.length) {
      showToast('В игре пока нет участников.');
      return;
    }
    pushHistory();
    let candidate = active[Math.floor(Math.random() * active.length)];
    if (active.length > 1 && candidate.id === state.buttonId) {
      candidate = active[(active.indexOf(candidate) + 1 + Math.floor(Math.random() * (active.length - 1))) % active.length];
    }
    state.buttonId = candidate.id;
    persist();
    renderAll();
    showToast(`Баттон (BTN) у ${candidate.name}.`);
  }

  function finishTournament() {
    if (state.finished) return;
    const active = getActivePlayers();
    if (active.length !== 1) {
      showToast('Чтобы завершить турнир, отметьте выбывших, пока не останется один игрок.');
      return;
    }
    const winner = active[0];
    requestConfirm({
      eyebrow: 'Финал',
      title: 'Завершить турнир?',
      text: `${winner.name} получит 1-е место и ${pointsForPlace(1)} очков. Остальные места уже зафиксированы.`,
      actionLabel: 'Завершить',
      onConfirm: () => {
        pushHistory();
        winner.place = 1;
        state.finished = true;
        state.buttonId = null;
        const timer = state.timer;
        if (timer.running) {
          timer.remaining = currentRemainingSeconds();
          timer.running = false;
          timer.endsAt = null;
        }
        persist();
        renderAll();
        showToast(`Турнир завершён. Победитель — ${winner.name}!`);
      }
    });
  }

  function requestNewTournament() {
    if (!state.players.length) {
      showToast('Сначала добавьте участников.');
      return;
    }
    const count = state.players.length;
    requestConfirm({
      eyebrow: 'Новый турнир',
      title: 'Начать новый турнир?',
      text: `Состав из ${count} игроков сохранится. Места, очки и баттон сбросятся, таймер вернётся к 1-му уровню и 10:00.`,
      actionLabel: 'Начать новый',
      onConfirm: () => {
        const players = state.players.map((player, index) => ({
          id: player.id,
          name: player.name,
          seat: index + 1,
          place: null
        }));
        state.players = players;
        state.finished = false;
        state.buttonId = null;
        state.history = [];
        state.timer = {
          stepIndex: 0,
          durations: DEFAULT_DURATIONS.slice(),
          remaining: DEFAULT_LEVEL_DURATIONS(),
          running: false,
          endsAt: null
        };
        cleanSeatsAndPlaces();
        persist();
        renderAll();
        showToast(`Новый турнир начат. Участников: ${count}.`);
      }
    });
  }

  function clearPlayers() {
    if (!state.players.length) return;
    requestConfirm({
      eyebrow: 'Состав',
      title: 'Очистить состав?',
      text: `Будут удалены все участники (${state.players.length}), их места и очки. Таймер останется как есть.`,
      actionLabel: 'Очистить',
      danger: true,
      onConfirm: () => {
        pushHistory();
        state.players = [];
        state.finished = false;
        state.buttonId = null;
        persist();
        renderAll();
        showToast('Состав очищен.', { label: 'Отменить', onClick: undoLast });
      }
    });
  }

  /* ---------- Timer actions ---------- */

  function toggleTimer() {
    const timer = state.timer;
    if (timer.running) {
      timer.remaining = currentRemainingSeconds();
      timer.running = false;
      timer.endsAt = null;
    } else {
      let seconds = timer.remaining;
      if (!seconds || seconds <= 0) seconds = timer.durations[timer.stepIndex];
      timer.remaining = seconds;
      timer.running = true;
      timer.endsAt = Date.now() + seconds * 1000;
    }
    lastSecond = currentRemainingSeconds();
    persist();
    renderTimer();
  }

  function adjustTimer(deltaSeconds) {
    const timer = state.timer;
    let next = currentRemainingSeconds() + deltaSeconds;
    if (next < 0) next = 0;
    if (next > 35999) next = 35999;
    timer.remaining = next;
    if (next <= 0) {
      timer.running = false;
      timer.endsAt = null;
    } else if (timer.running) {
      timer.endsAt = Date.now() + next * 1000;
    } else {
      timer.endsAt = null;
    }
    lastSecond = currentRemainingSeconds();
    persist();
    renderTimer();
  }

  function resetTimer() {
    const timer = state.timer;
    timer.remaining = timer.durations[timer.stepIndex];
    if (timer.remaining <= 0) timer.remaining = DEFAULT_LEVEL_SECONDS;
    if (timer.running) timer.endsAt = Date.now() + timer.remaining * 1000;
    else timer.endsAt = null;
    lastSecond = currentRemainingSeconds();
    persist();
    renderTimer();
    showToast('Текущее время шага сброшено.');
  }

  function goToNextStep() {
    const timer = state.timer;
    const nextIndex = timer.stepIndex + 1;
    if (!STEPS[nextIndex]) {
      showToast('Это последний уровень турнира.');
      return;
    }
    timer.stepIndex = nextIndex;
    timer.remaining = timer.durations[nextIndex];
    timer.endsAt = timer.running ? Date.now() + timer.remaining * 1000 : null;
    lastSecond = timer.remaining;
    persist();
    renderAll();
    const step = STEPS[nextIndex];
    showToast(step.type === 'break'
      ? `Перерыв после уровня ${step.afterLevel}.`
      : `Уровень ${step.level} · блайнды ${step.small} / ${step.big}.`);
  }

  function applyTimeForm() {
    setTimeError('');
    el.timeMinutes.removeAttribute('aria-invalid');
    el.timeSeconds.removeAttribute('aria-invalid');
    const minutesRaw = el.timeMinutes.value.trim();
    const secondsRaw = el.timeSeconds.value.trim();
    const minutes = Number(minutesRaw);
    const seconds = Number(secondsRaw);
    if (minutesRaw === '' || secondsRaw === '' || !Number.isInteger(minutes) || !Number.isInteger(seconds)) {
      setTimeError('Введите целые минуты и секунды.');
      return;
    }
    if (minutes < 0 || minutes > 599) {
      el.timeMinutes.setAttribute('aria-invalid', 'true');
      setTimeError('Минуты: от 0 до 599.');
      el.timeMinutes.focus();
      return;
    }
    if (seconds < 0 || seconds > 59) {
      el.timeSeconds.setAttribute('aria-invalid', 'true');
      setTimeError('Секунды: от 0 до 59.');
      el.timeSeconds.focus();
      return;
    }
    const total = minutes * 60 + seconds;
    if (total <= 0) {
      setTimeError('Укажите время больше нуля.');
      el.timeMinutes.focus();
      return;
    }

    const timer = state.timer;
    if (el.applyAllLevels.checked) {
      timer.durations = STEPS.map(() => total);
    } else {
      timer.durations[timer.stepIndex] = total;
    }
    timer.remaining = total;
    timer.endsAt = timer.running ? Date.now() + total * 1000 : null;
    lastSecond = total;
    persist();
    closeDialog(el.timeDialog);
    renderAll();
    showToast(el.applyAllLevels.checked
      ? `Время ${formatDuration(total)} применено ко всем уровням и перерывам.`
      : `Время шага: ${formatDuration(total)}.`);
  }

  function DEFAULT_LEVEL_DURATIONS() {
    return DEFAULT_LEVEL_SECONDS;
  }

  /* ---------- Events ---------- */

  function bindEvents() {
    el.openAdmin.addEventListener('click', () => openDrawer());
    el.closeAdmin.addEventListener('click', () => closeDrawer(true));
    el.drawerBackdrop.addEventListener('click', () => closeDrawer(true));
    el.quickAddBtn.addEventListener('click', openDrawerAndFocus);

    el.addPlayerForm.addEventListener('submit', event => {
      event.preventDefault();
      if (addPlayer(el.playerName.value)) {
        if (!state.finished) el.playerName.focus();
      }
    });
    el.playerName.addEventListener('input', () => {
      if (!el.addPlayerError.hidden) setAddError('');
    });

    el.adminPlayerList.addEventListener('click', event => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const playerId = button.dataset.playerId;
      if (button.dataset.action === 'out') markPlayerOut(playerId);
      else if (button.dataset.action === 'delete') requestDeletePlayer(playerId);
    });
    el.adminPlayerList.addEventListener('change', event => {
      const input = event.target.closest('.admin-name-input');
      if (!input) return;
      renamePlayer(input.dataset.playerId, input.value);
    });
    el.adminPlayerList.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target.classList.contains('admin-name-input')) {
        event.preventDefault();
        event.target.blur();
      }
    });

    el.undoBtn.addEventListener('click', undoLast);
    el.drawSeatsBtn.addEventListener('click', drawSeats);
    el.drawButtonBtn.addEventListener('click', drawButton);
    el.finishTournamentBtn.addEventListener('click', finishTournament);
    el.newTournamentBtn.addEventListener('click', requestNewTournament);
    el.clearPlayersBtn.addEventListener('click', clearPlayers);

    el.toggleTimer.addEventListener('click', toggleTimer);
    el.minusMinute.addEventListener('click', () => adjustTimer(-60));
    el.plusMinute.addEventListener('click', () => adjustTimer(60));
    el.openTimeDialog.addEventListener('click', openTimeDialog);
    el.drawerTimeBtn.addEventListener('click', openTimeDialog);
    el.resetTimerBtn.addEventListener('click', resetTimer);
    el.nextStepBtn.addEventListener('click', goToNextStep);
    el.timeForm.addEventListener('submit', event => {
      event.preventDefault();
      applyTimeForm();
    });
    el.timeMinutes.addEventListener('input', () => {
      if (!el.timeError.hidden) setTimeError('');
      el.timeMinutes.removeAttribute('aria-invalid');
    });
    el.timeSeconds.addEventListener('input', () => {
      if (!el.timeError.hidden) setTimeError('');
      el.timeSeconds.removeAttribute('aria-invalid');
    });
    el.timeDialog.querySelectorAll('[data-preset-minutes]').forEach(button => {
      button.addEventListener('click', () => {
        el.timeMinutes.value = button.dataset.presetMinutes;
        el.timeSeconds.value = '0';
        el.applyAllLevels.checked = false;
        setTimeError('');
        el.timeMinutes.removeAttribute('aria-invalid');
        el.timeSeconds.removeAttribute('aria-invalid');
      });
    });
    el.timeDialog.querySelectorAll('[data-close-dialog]').forEach(button => {
      button.addEventListener('click', () => closeDialog(el.timeDialog));
    });

    el.confirmDialog.querySelectorAll('[data-close-dialog]').forEach(button => {
      button.addEventListener('click', () => closeDialog(el.confirmDialog));
    });
    el.confirmDialog.addEventListener('close', () => { confirmCallback = null; });
    el.confirmActionBtn.addEventListener('click', () => {
      const callback = confirmCallback;
      confirmCallback = null;
      closeDialog(el.confirmDialog);
      if (callback) callback();
    });

    document.querySelectorAll('[data-open-rules]').forEach(button => {
      button.addEventListener('click', () => openModal(el.rulesDialog));
    });
    el.rulesDialog.querySelectorAll('[data-close-dialog]').forEach(button => {
      button.addEventListener('click', () => closeDialog(el.rulesDialog));
    });

    document.querySelectorAll('dialog.modal').forEach(dialog => {
      dialog.addEventListener('click', event => {
        if (event.target === dialog) closeDialog(dialog);
      });
    });

    el.fullscreenBtn.addEventListener('click', toggleFullscreen);

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && el.adminDrawer.classList.contains('is-open') && !document.querySelector('dialog[open]')) {
        closeDrawer(true);
      }
    });
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      const root = document.documentElement;
      if (root.requestFullscreen) {
        root.requestFullscreen().catch(() => showToast('Не удалось открыть полноэкранный режим.'));
      } else {
        showToast('Полноэкранный режим недоступен в этом браузере.');
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => showToast('Не удалось выйти из полноэкранного режима.'));
    }
  }
})();
