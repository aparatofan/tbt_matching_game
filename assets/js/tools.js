/**
 * TBT Teaching Tools — front-end generator and game library.
 *
 * Plain ES2018, no build step and no framework, matching the rest of the
 * plugin. Every write goes through the owner-scoped REST API; nothing here is
 * a security boundary.
 */
(function () {
	'use strict';

	var config = window.TBTMGTools || {};
	var strings = config.strings || {};

	function t(key) {
		return typeof strings[key] === 'string' ? strings[key] : '';
	}

	function sprintf(template, values) {
		var index = 0;
		return String(template).replace(/%(\d+\$)?[ds]/g, function (match, position) {
			var pick = position ? parseInt(position, 10) - 1 : index++;
			return typeof values[pick] === 'undefined' ? match : String(values[pick]);
		});
	}

	function el(tag, className, text) {
		var node = document.createElement(tag);
		if (className) {
			node.className = className;
		}
		if (typeof text !== 'undefined' && text !== null) {
			node.textContent = String(text);
		}
		return node;
	}

	function request(url, options) {
		var settings = options || {};
		var init = {
			method: settings.method || 'GET',
			credentials: 'same-origin',
			headers: {
				'Content-Type': 'application/json',
				'X-WP-Nonce': config.nonce
			}
		};

		if (settings.body) {
			init.body = JSON.stringify(settings.body);
		}

		return window.fetch(url, init).then(function (response) {
			return response.json().catch(function () {
				return {};
			}).then(function (payload) {
				if (response.ok) {
					return payload;
				}

				var error = new Error(payload && payload.message ? payload.message : t('networkError'));
				error.status = response.status;
				error.code = payload && payload.code ? payload.code : '';
				throw error;
			});
		});
	}

	function messageFor(error) {
		if (!error) {
			return t('networkError');
		}
		if (error.code === 'rest_cookie_invalid_nonce') {
			return t('sessionExpired');
		}
		if (error.status === 429) {
			return t('quota');
		}
		return error.message || t('networkError');
	}

	function notify(root, message, isError) {
		var box = root.querySelector('[data-tbtmg-notice]');
		if (!box) {
			return;
		}

		box.textContent = message || '';
		box.classList.toggle('tbtmg-notice--error', !!isError);
		box.hidden = !message;
	}

	function formatDate(iso) {
		if (!iso) {
			return '';
		}
		var date = new Date(iso);
		if (isNaN(date.getTime())) {
			return '';
		}
		return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
	}

	/**
	 * Add game_id to a page URL without disturbing what it already carries.
	 */
	function appendGameId(base, id) {
		var target = String(base);
		var hash = '';
		var index = target.indexOf('#');

		if (index !== -1) {
			hash = target.slice(index);
			target = target.slice(0, index);
		}

		return target + (target.indexOf('?') === -1 ? '?' : '&') + 'game_id=' + encodeURIComponent(id) + hash;
	}

	/**
	 * The clipboard API first; a hidden textarea and execCommand('copy') when
	 * it is missing or refuses (no permission, not a secure context).
	 */
	function copyToClipboard(value) {
		if (window.navigator.clipboard && window.navigator.clipboard.writeText) {
			return window.navigator.clipboard.writeText(value).catch(function () {
				return copyWithTextarea(value);
			});
		}

		return copyWithTextarea(value);
	}

	function copyWithTextarea(value) {
		return new Promise(function (resolve, reject) {
			var field = document.createElement('textarea');
			field.value = value;
			field.setAttribute('readonly', 'readonly');
			field.style.position = 'fixed';
			field.style.opacity = '0';
			document.body.appendChild(field);
			field.select();
			try {
				document.execCommand('copy');
				resolve();
			} catch (error) {
				reject(error);
			}
			document.body.removeChild(field);
		});
	}

	/**
	 * One labelled, read-only field with its Copy button, an optional extra
	 * control after it, and a help line underneath.
	 */
	function shareField(labelText, value, copyLabel, extra, hintText) {
		var wrap = el('div', 'tbtmg-sharefield');
		var id = 'tbtmg-share-' + Math.random().toString(36).slice(2, 9);
		var label = el('label', 'tbtmg-label', labelText);
		var row = el('div', 'tbtmg-linkrow');
		var field = document.createElement('input');
		var button = el('button', 'tbtmg-btn tbtmg-btn--ghost', copyLabel);

		field.type = 'text';
		field.className = 'tbtmg-input tbtmg-input--mono';
		field.readOnly = true;
		field.value = value;
		field.id = id;
		label.setAttribute('for', id);
		button.type = 'button';

		button.addEventListener('click', function () {
			copyToClipboard(value).then(function () {
				button.textContent = t('copied');
				window.setTimeout(function () {
					button.textContent = copyLabel;
				}, 1600);
			}).catch(function () {
				field.select();
			});
		});

		row.append(field, button);
		if (extra) {
			row.append(extra);
		}
		wrap.append(label, row);
		if (hintText) {
			wrap.append(el('p', 'tbtmg-help', hintText));
		}
		return wrap;
	}

	/**
	 * Draw a QR code into its figure in the token colours. Without the
	 * library the figure is simply hidden: the link still works.
	 */
	function drawQr(target, url) {
		if (!target) {
			return;
		}
		if (!url || typeof window.QRCode === 'undefined') {
			target.hidden = true;
			return;
		}

		var css = window.getComputedStyle(document.documentElement);
		var opts = { text: url, width: 176, height: 176, correctLevel: window.QRCode.CorrectLevel.M };
		var dark = css.getPropertyValue('--tbt-ink').trim();
		var light = css.getPropertyValue('--tbt-surface').trim();
		if (dark && light) {
			opts.colorDark = dark;
			opts.colorLight = light;
		}

		/* eslint-disable-next-line no-new */
		new window.QRCode(target, opts);
	}

	/**
	 * The share panel, laid out as Translation Drill's (see
	 * docs/APPROVE-AND-SHARE-STANDARD.md): the QR code beside the student
	 * link, and the shortcode that puts the game in a lesson under it. Used by
	 * the generator's last stage (published games only) and by a library
	 * row's Share button, which also opens for a draft and then shows a note
	 * instead of the link.
	 */
	function buildShare(game) {
		var panel = el('div', 'tbtmg-share');

		if (!game || game.status !== 'publish' || !game.permalink) {
			panel.append(el('p', 'tbtmg-help tbtmg-share__note', t('draftNoShare')));
			return panel;
		}

		var qr = el('figure', 'tbtmg-qr');
		qr.setAttribute('aria-label', t('qrLabel'));

		var body = el('div', 'tbtmg-share-body');
		var open = el('a', 'tbtmg-btn tbtmg-btn--ghost tbtmg-btn--fill', t('open'));
		open.href = game.permalink;
		open.target = '_blank';
		open.rel = 'noopener';

		body.append(shareField(t('studentLink'), game.permalink, t('copyLink'), open, t('linkHint')));
		if (game.shortcode) {
			body.append(shareField(t('lessonLabel'), game.shortcode, t('copyShortcode'), null, t('shortcodeHint')));
		}

		panel.append(qr, body);
		drawQr(qr, game.permalink);
		return panel;
	}

	/**
	 * The create dialog: name the game, and it exists.
	 *
	 * Mounted on <body> rather than beside the button that opened it. A tool can
	 * sit inside a Divi section carrying its own transform, and a transformed
	 * ancestor makes position: fixed resolve against that element instead of the
	 * viewport — the overlay would then cover part of the page, not the page.
	 *
	 * @param {Object} options opener element and the generator URL to land on.
	 */
	function openCreateDialog(options) {
		var max = parseInt(config.titleMax, 10) || 30;
		var uid = 'tbtmg-create-' + Math.random().toString(36).slice(2, 9);
		var overlay = el('div', 'tbt tbt-tool tbtmg-modal');
		var dialog = el('div', 'tbtmg-modal__dialog');
		var heading = el('h2', 'tbtmg-modal__title', t('createHeading'));
		var field = el('div', 'tbtmg-field');
		var label = el('label', null, t('titleLabel'));
		var input = document.createElement('input');
		var counter = el('p', 'tbtmg-modal__count');
		var errorBox = el('p', 'tbtmg-notice tbtmg-notice--error tbtmg-modal__error');
		var actions = el('div', 'tbtmg-modal__actions');
		var cancel = el('button', 'tbtmg-button', t('cancel'));
		var create = el('button', 'tbtmg-button tbtmg-button--primary', t('create'));
		var pending = false;

		dialog.setAttribute('role', 'dialog');
		dialog.setAttribute('aria-modal', 'true');
		dialog.setAttribute('aria-labelledby', uid + '-title');
		heading.id = uid + '-title';

		input.type = 'text';
		input.id = uid + '-input';
		input.maxLength = max;
		input.autocomplete = 'off';
		label.setAttribute('for', input.id);

		counter.id = uid + '-count';
		// The cap is a hero layout constraint, so the boundary is shown rather
		// than discovered by having the title silently truncated.
		counter.setAttribute('aria-live', 'polite');
		input.setAttribute('aria-describedby', counter.id);

		errorBox.hidden = true;
		cancel.type = 'button';
		create.type = 'button';

		function showError(message) {
			errorBox.textContent = message || '';
			errorBox.hidden = !message;
		}

		function sync() {
			counter.textContent = sprintf(t('charsLeft'), [Math.max(0, max - input.value.length)]);
			create.disabled = pending || input.value.trim() === '';
		}

		function focusable() {
			return Array.prototype.filter.call(dialog.querySelectorAll('input, button'), function (node) {
				return !node.disabled;
			});
		}

		function close() {
			// A create is already on its way; letting the dialog go now would
			// leave the teacher on the library with a draft appearing behind them.
			if (pending) {
				return;
			}

			overlay.remove();
			if (options.opener && typeof options.opener.focus === 'function') {
				options.opener.focus();
			}
		}

		function submit() {
			var title = input.value.trim();
			if (!title || pending) {
				return;
			}

			pending = true;
			create.disabled = true;
			cancel.disabled = true;
			create.textContent = t('creating');
			showError('');

			request(config.restBase, { method: 'POST', body: { title: title } }).then(function (response) {
				var game = response && response.game ? response.game : null;
				if (!game || !game.id) {
					throw new Error(t('createFailed'));
				}

				/*
				 * The response also carries the validation message explaining
				 * why a game with no pairs cannot publish yet. That is the
				 * expected outcome here, not a failure: the draft exists, and
				 * the generator is where the pairs get added.
				 */
				window.location.href = appendGameId(options.generatorUrl, game.id);
			}).catch(function (error) {
				pending = false;
				cancel.disabled = false;
				create.textContent = t('create');
				sync();
				showError(messageFor(error));
				input.focus();
			});
		}

		overlay.addEventListener('click', function (event) {
			if (event.target === overlay) {
				close();
			}
		});

		overlay.addEventListener('keydown', function (event) {
			if (event.key === 'Escape') {
				event.preventDefault();
				close();
				return;
			}

			if (event.key !== 'Tab') {
				return;
			}

			var nodes = focusable();
			if (!nodes.length) {
				event.preventDefault();
				return;
			}

			var first = nodes[0];
			var last = nodes[nodes.length - 1];

			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		});

		input.addEventListener('input', sync);
		input.addEventListener('keydown', function (event) {
			if (event.key === 'Enter') {
				event.preventDefault();
				submit();
			}
		});
		cancel.addEventListener('click', close);
		create.addEventListener('click', submit);

		field.append(label, input, counter);
		actions.append(cancel, create);
		dialog.append(heading, field, errorBox, actions);
		overlay.append(dialog);
		document.body.appendChild(overlay);

		sync();
		input.focus();
	}

	/**
	 * The generator tool.
	 */
	function initGenerator(root) {
		var gameId = parseInt(root.getAttribute('data-tbtmg-game-id'), 10) || 0;
		var pairsList = root.querySelector('[data-tbtmg-pairs]');
		var validation = root.querySelector('[data-tbtmg-pair-validation]');
		var pairCountBadge = root.querySelector('[data-tbtmg-pair-count]');
		var sharePanel = root.querySelector('[data-tbtmg-share]');
		var saveButton = root.querySelector('[data-tbtmg-save]');
		var draftButton = root.querySelector('[data-tbtmg-draft]');
		var previewLink = root.querySelector('[data-tbtmg-preview]');
		var unpublishButton = root.querySelector('[data-tbtmg-unpublish]');
		var stateLine = root.querySelector('[data-tbtmg-state-line]');
		var anotherRow = root.querySelector('[data-tbtmg-another-row]');
		var anotherLink = root.querySelector('[data-tbtmg-another]');
		var saveStatus = root.querySelector('[data-tbtmg-save-status]');
		var generateButton = root.querySelector('[data-tbtmg-generate]');
		var generateStatus = root.querySelector('[data-tbtmg-generate-status]');
		var discardButton = root.querySelector('[data-tbtmg-discard]');
		var discardRow = root.querySelector('[data-tbtmg-discard-row]');
		var discardStatus = root.querySelector('[data-tbtmg-discard-status]');
		var libraryUrl = root.getAttribute('data-tbtmg-library-url') || '';
		// The saved game as the last stage draws it: '' before the first save,
		// then 'draft' or 'publish', with the links the server last returned.
		var status = gameId ? (root.getAttribute('data-tbtmg-status') || '') : '';
		var permalink = root.getAttribute('data-tbtmg-permalink') || '';
		var previewUrl = root.getAttribute('data-tbtmg-preview-url') || '';
		var shortcode = root.getAttribute('data-tbtmg-shortcode') || '';
		var pairs = [];
		var generation = null;

		function fieldValue(name) {
			var node = root.querySelector('[data-tbtmg-field="' + name + '"]');
			return node ? node.value : '';
		}

		function setFieldValue(name, value) {
			var node = root.querySelector('[data-tbtmg-field="' + name + '"]');
			if (node) {
				node.value = typeof value === 'string' ? value : '';
			}
		}

		function generatorValue(name) {
			var node = root.querySelector('[data-tbtmg-generator="' + name + '"]');
			return node ? node.value : '';
		}

		/**
		 * The chosen band. Falls back to the hidden carrier a teacher without
		 * generation rights gets instead of the picker, so saving from the
		 * Wording stage preserves the level rather than clearing it.
		 */
		function currentLevel() {
			var chosen = root.querySelector('[data-tbtmg-levels] .tbtmg-level__input:checked');
			return chosen ? chosen.value : fieldValue('level');
		}

		function renderPairs() {
			pairsList.replaceChildren();

			pairs.forEach(function (pair, index) {
				var row = el('li', 'tbtmg-pair');
				var heading = el('span', 'tbtmg-pair__index', sprintf(t('pairLabel'), [index + 1]));
				var left = document.createElement('textarea');
				var right = document.createElement('textarea');
				var actions = el('div', 'tbtmg-pair__actions');
				var up = el('button', 'tbtmg-icon-button', '↑');
				var down = el('button', 'tbtmg-icon-button', '↓');
				var remove = el('button', 'tbtmg-icon-button tbtmg-icon-button--danger', '×');

				left.className = 'tbtmg-pair__side';
				right.className = 'tbtmg-pair__side';
				left.rows = 2;
				right.rows = 2;
				left.maxLength = 500;
				right.maxLength = 500;
				left.value = pair.left || '';
				right.value = pair.right || '';
				left.setAttribute('aria-label', t('left') + ' — ' + sprintf(t('pairLabel'), [index + 1]));
				right.setAttribute('aria-label', t('right') + ' — ' + sprintf(t('pairLabel'), [index + 1]));
				left.placeholder = t('left');
				right.placeholder = t('right');

				left.addEventListener('input', function () {
					pairs[index].left = left.value;
					updateValidation();
				});
				right.addEventListener('input', function () {
					pairs[index].right = right.value;
					updateValidation();
				});

				[up, down, remove].forEach(function (button) {
					button.type = 'button';
				});
				up.setAttribute('aria-label', t('moveUp'));
				down.setAttribute('aria-label', t('moveDown'));
				remove.setAttribute('aria-label', t('removePair'));
				up.disabled = index === 0;
				down.disabled = index === pairs.length - 1;

				up.addEventListener('click', function () {
					var previous = pairs[index - 1];
					pairs[index - 1] = pairs[index];
					pairs[index] = previous;
					renderPairs();
				});
				down.addEventListener('click', function () {
					var next = pairs[index + 1];
					pairs[index + 1] = pairs[index];
					pairs[index] = next;
					renderPairs();
				});
				remove.addEventListener('click', function () {
					pairs.splice(index, 1);
					renderPairs();
				});

				actions.append(up, down, remove);
				row.append(heading, left, right, actions);
				pairsList.append(row);
			});

			updateValidation();
		}

		function completePairs() {
			return pairs.filter(function (pair) {
				return String(pair.left || '').trim() !== '' && String(pair.right || '').trim() !== '';
			});
		}

		function updateValidation() {
			var complete = completePairs().length;
			var summary = sprintf(t('pairCount'), [complete, config.minPairs, config.maxPairs]);

			if (pairCountBadge) {
				pairCountBadge.textContent = summary;
			}

			if (!validation) {
				return;
			}

			var problem = '';
			if (complete < config.minPairs || complete > config.maxPairs) {
				problem = summary;
			} else if (complete !== pairs.length) {
				problem = t('pairsIncomplete');
			}

			validation.textContent = problem;
			validation.classList.toggle('is-invalid', problem !== '');
		}

		function setPairs(next) {
			pairs = (next || []).map(function (pair) {
				return { left: pair.left || '', right: pair.right || '' };
			});
			if (!pairs.length) {
				pairs = [];
				for (var index = 0; index < config.minPairs; index += 1) {
					pairs.push({ left: '', right: '' });
				}
			}
			renderPairs();
		}

		/**
		 * Bring the last stage in line with the saved state, per
		 * docs/APPROVE-AND-SHARE-STANDARD.md §2: the state line, which of the
		 * four actions show, the publish button's label, Preview's target,
		 * and — published with a link only — the share panel and "Create
		 * another game" below the stage.
		 *
		 * @return {boolean} Whether the share panel is showing.
		 */
		function refreshApprove() {
			var saved = !!gameId && status !== '';
			var published = saved && status === 'publish';
			var live = published && permalink !== '';
			var previewTarget = published ? permalink : previewUrl;

			if (stateLine) {
				stateLine.textContent = !saved ? t('stateNew') : (published ? t('statePublished') : t('stateDraft'));
			}
			if (draftButton) {
				draftButton.hidden = published;
			}
			if (previewLink) {
				previewLink.hidden = !saved || !previewTarget;
				previewLink.href = previewTarget || '#';
			}
			if (saveButton) {
				saveButton.textContent = published ? t('saveChanges') : t('approvePublish');
			}
			if (unpublishButton) {
				unpublishButton.hidden = !published;
			}
			if (discardRow) {
				discardRow.hidden = !(saved && !published && libraryUrl);
			}

			if (sharePanel) {
				sharePanel.replaceChildren();
				if (live) {
					// buildShare() wraps its own .tbtmg-share; the slot only
					// carries it, so its children are lifted straight in.
					var built = buildShare({ status: status, permalink: permalink, shortcode: shortcode });
					while (built.firstChild) {
						sharePanel.append(built.firstChild);
					}
				}
				sharePanel.hidden = !live;
			}

			if (anotherRow && anotherLink) {
				var target = live ? newGameUrl() : '';
				if (target) {
					anotherLink.href = target;
				}
				anotherRow.hidden = !target;
			}

			return live;
		}

		/** The generator with no game id: an empty game. */
		function newGameUrl() {
			try {
				var url = new URL(config.generatorUrl || window.location.href, window.location.href);
				url.searchParams.delete('game_id');
				url.hash = '';
				return url.toString();
			} catch (error) {
				return '';
			}
		}

		function setBusy(busy) {
			[draftButton, saveButton, unpublishButton].forEach(function (button) {
				if (button) {
					button.disabled = busy;
				}
			});
			// An <a> cannot be disabled, so it is taken out of reach instead.
			if (previewLink) {
				if (busy) {
					previewLink.setAttribute('aria-disabled', 'true');
					previewLink.style.pointerEvents = 'none';
				} else {
					previewLink.removeAttribute('aria-disabled');
					previewLink.style.pointerEvents = '';
				}
			}
		}

		function payload() {
			return {
				title: fieldValue('title'),
				topic: fieldValue('topic'),
				level: currentLevel(),
				eyebrow: fieldValue('eyebrow'),
				instructions: fieldValue('instructions'),
				left_column_title: fieldValue('left_column_title'),
				right_column_title: fieldValue('right_column_title'),
				completion_title: fieldValue('completion_title'),
				completion_message: fieldValue('completion_message'),
				pairs: pairs.map(function (pair) {
					return { left: pair.left, right: pair.right };
				}),
				generation: generation || undefined
			};
		}

		function generate() {
			var topic = generatorValue('topic');
			if (!topic.trim()) {
				generateStatus.textContent = t('needTopic');
				return;
			}

			generateButton.disabled = true;
			generateStatus.textContent = t('generating');
			notify(root, '');

			request(config.generateUrl, {
				method: 'POST',
				body: {
					topic: topic,
					pair_count: parseInt(generatorValue('count'), 10) || config.minPairs,
					additional_instructions: generatorValue('instructions'),
					level: currentLevel()
				}
			}).then(function (response) {
				var game = response.game || {};
				generation = game.generation || null;

				if (!fieldValue('title').trim()) {
					setFieldValue('title', topic.split('\n')[0].slice(0, 200));
				}
				['topic', 'eyebrow', 'instructions', 'left_column_title', 'right_column_title', 'completion_title', 'completion_message'].forEach(function (key) {
					if (typeof game[key] === 'string' && game[key] !== '') {
						setFieldValue(key, game[key]);
					}
				});

				setPairs(game.pairs);
				openPanelContaining(pairsList);
				generateStatus.textContent = t('generated');
			}).catch(function (error) {
				generateStatus.textContent = '';
				notify(root, messageFor(error), true);
			}).then(function () {
				generateButton.disabled = false;
			});
		}

		/**
		 * Save as a draft or ask to publish.
		 *
		 * 'draft' always saves. 'publish' is refused by the server, with the
		 * validation message, when the pairs cannot be published; nothing is
		 * written then, so the edits stay on screen and a live game keeps its
		 * last good content. A draft save of a published game is Back to
		 * draft — Save draft itself is hidden while the game is live.
		 *
		 * @param {string} wanted 'draft' or 'publish'.
		 */
		function save(wanted) {
			if (!fieldValue('title').trim()) {
				notify(root, t('needTitle'), true);
				return;
			}

			var wasPublished = !!gameId && status === 'publish';
			var body = payload();
			body.status = wanted;

			setBusy(true);
			saveStatus.textContent = t('saving');
			notify(root, '');

			var url = gameId ? config.restBase + '/' + gameId : config.restBase;

			request(url, { method: gameId ? 'PUT' : 'POST', body: body }).then(function (response) {
				var game = response.game || {};
				if (game.id) {
					gameId = game.id;
					root.setAttribute('data-tbtmg-game-id', String(game.id));
				}

				status = response.status === 'publish' ? 'publish' : 'draft';
				permalink = status === 'publish' ? (game.permalink || '') : '';
				previewUrl = game.preview || previewUrl;
				shortcode = game.shortcode || shortcode;

				var published = status === 'publish';
				saveStatus.textContent = !published
					? t('savedDraft')
					: (wasPublished ? t('savedLive') : t('savedPublished'));
				if (response.message) {
					notify(root, response.message, true);
				}

				if (refreshApprove() && published && !wasPublished && sharePanel) {
					sharePanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
				}
			}).catch(function (error) {
				saveStatus.textContent = '';
				notify(root, messageFor(error), true);
			}).then(function () {
				setBusy(false);
			});
		}

		/**
		 * Discard is for an abandoned draft. A save that publishes the game
		 * takes the button away without a reload: from that point the library's
		 * Delete is the only way to remove it, where a teacher can see it
		 * leaving the whole collection.
		 */
		function discard() {
			if (!gameId || !libraryUrl) {
				return;
			}

			// Name the game being discarded: on a page with one title field and
			// three panels, "this game" is not specific enough to act on.
			var title = fieldValue('title').trim();
			if (!window.confirm(title ? sprintf(t('confirmDiscard'), [title]) : t('confirmDelete'))) {
				return;
			}

			discardButton.disabled = true;
			discardStatus.textContent = t('discarding');
			notify(root, '');

			request(config.restBase + '/' + gameId, { method: 'DELETE' }).then(function () {
				window.location.href = libraryUrl;
			}).catch(function (error) {
				discardStatus.textContent = '';
				discardButton.disabled = false;
				notify(root, messageFor(error), true);
			});
		}

		function openPanelContaining(node) {
			var panel = node ? node.closest('[data-tbtmg-panel]') : null;
			if (!panel || panel.classList.contains('is-open')) {
				return;
			}
			var toggle = panel.querySelector('.tbtmg-panel__toggle');
			if (toggle) {
				toggle.click();
			}
		}

		setPairs(initialPairs(root));

		if (generateButton) {
			generateButton.addEventListener('click', generate);
		}
		if (saveButton) {
			saveButton.addEventListener('click', function () {
				save('publish');
			});
		}
		if (draftButton) {
			draftButton.addEventListener('click', function () {
				save('draft');
			});
		}
		if (unpublishButton) {
			unpublishButton.addEventListener('click', function () {
				if (window.confirm(t('confirmUnpublish'))) {
					save('draft');
				}
			});
		}
		if (discardButton) {
			discardButton.addEventListener('click', discard);
		}

		refreshApprove();

		var addPair = root.querySelector('[data-tbtmg-add-pair]');
		if (addPair) {
			addPair.addEventListener('click', function () {
				if (pairs.length >= config.maxPairs) {
					updateValidation();
					return;
				}
				pairs.push({ left: '', right: '' });
				renderPairs();
				var fields = pairsList.querySelectorAll('.tbtmg-pair__side');
				if (fields.length) {
					fields[fields.length - 2].focus();
				}
			});
		}

		initImport();

		/**
		 * "Import pairs": a pasted list becomes rows in the pair editor.
		 * Nothing is saved here; the teacher reviews and saves as usual.
		 */
		function initImport() {
			var toggle = root.querySelector('[data-tbtmg-import-toggle]');
			var box = root.querySelector('[data-tbtmg-import]');
			var text = root.querySelector('[data-tbtmg-import-text]');
			var replaceRow = root.querySelector('[data-tbtmg-import-replace-row]');
			var replace = root.querySelector('[data-tbtmg-import-replace]');
			var apply = root.querySelector('[data-tbtmg-import-apply]');
			var cancel = root.querySelector('[data-tbtmg-import-cancel]');
			var importStatus = root.querySelector('[data-tbtmg-import-status]');

			if (!toggle || !box || !text || !apply) {
				return;
			}

			function say(message, isError) {
				if (importStatus) {
					importStatus.textContent = message;
					importStatus.classList.toggle('is-error', !!isError);
				}
			}

			// Rows the teacher has started on, even half-filled ones, are kept.
			function startedPairs() {
				return pairs.filter(function (pair) {
					return String(pair.left || '').trim() !== '' || String(pair.right || '').trim() !== '';
				});
			}

			function show(open) {
				box.hidden = !open;
				toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
				if (open) {
					var started = startedPairs().length > 0;
					if (replaceRow) {
						replaceRow.hidden = !started;
					}
					if (replace) {
						replace.checked = false;
					}
					say('');
					text.focus();
				}
			}

			toggle.addEventListener('click', function () {
				show(box.hidden);
			});

			if (cancel) {
				cancel.addEventListener('click', function () {
					show(false);
					toggle.focus();
				});
			}

			apply.addEventListener('click', function () {
				var result = parsePairs(text.value);
				var base = (replace && replace.checked) ? [] : startedPairs();
				var room = Math.max(0, config.maxPairs - base.length);
				var taken = result.pairs.slice(0, room);
				var leftOut = result.pairs.length - taken.length;
				var notes = [];

				if (!result.pairs.length) {
					say(t('importNothing'), true);
					text.focus();
					return;
				}

				if (!taken.length) {
					say(sprintf(t('importNoRoom'), [config.maxPairs]), true);
					return;
				}

				setPairs(base.concat(taken));

				notes.push(taken.length === 1 ? t('importDoneOne') : sprintf(t('importDone'), [taken.length]));
				if (leftOut > 0) {
					notes.push(sprintf(t('importFull'), [leftOut, config.maxPairs]));
				}
				if (result.skipped.length) {
					notes.push(sprintf(t('importSkipped'), [result.skipped.join(', ')]));
				}

				text.value = '';
				show(false);
				say(notes.join(' '), leftOut > 0 || result.skipped.length > 0);
				toggle.focus();
			});
		}
	}

	/**
	 * Read pasted pairs: one per line, the two sides split at the first tab
	 * (two spreadsheet columns) or, failing that, the first "|". Blank lines
	 * are ignored, and so is a header line that just says Left / Right.
	 *
	 * @param {string} raw Pasted text.
	 * @return {{pairs: Array, skipped: Array}} Pairs, and the line numbers that had no separator or an empty side.
	 */
	function parsePairs(raw) {
		var lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n');
		var pairs = [];
		var skipped = [];

		function clean(value) {
			var v = String(value).trim();
			// A spreadsheet cell copied with quotes around it.
			if (v.length > 1 && v.charAt(0) === '"' && v.charAt(v.length - 1) === '"') {
				v = v.slice(1, -1).replace(/""/g, '"').trim();
			}
			return v.replace(/\s+/g, ' ').slice(0, 500);
		}

		lines.forEach(function (line, index) {
			if (line.trim() === '') {
				return;
			}

			var left;
			var right;
			var cut = line.indexOf('\t');
			if (cut >= 0) {
				// Spreadsheet columns: the first two cells; any further columns are ignored.
				var cells = line.split('\t');
				left = clean(cells[0]);
				right = clean(cells[1]);
			} else {
				cut = line.indexOf('|');
				if (cut < 0) {
					skipped.push(index + 1);
					return;
				}
				left = clean(line.slice(0, cut));
				right = clean(line.slice(cut + 1));
			}

			if (pairs.length === 0 && /^left$/i.test(left) && /^right$/i.test(right)) {
				return;
			}
			if (left === '' || right === '') {
				skipped.push(index + 1);
				return;
			}

			pairs.push({ left: left, right: right });
		});

		return { pairs: pairs, skipped: skipped };
	}

	/**
	 * Pairs handed over from the server for an existing game.
	 */
	function initialPairs(root) {
		var island = root.querySelector('[data-tbtmg-initial-pairs]');
		if (!island) {
			return [];
		}

		try {
			var parsed = JSON.parse(island.textContent);
			return Array.isArray(parsed) ? parsed : [];
		} catch (error) {
			return [];
		}
	}

	/**
	 * The library tool.
	 */
	function initLibrary(root) {
		var list = root.querySelector('[data-tbtmg-list]');
		var pagination = root.querySelector('[data-tbtmg-pagination]');
		var search = root.querySelector('[data-tbtmg-search]');
		var levelFilter = root.querySelector('[data-tbtmg-level-filter]');
		var createButton = root.querySelector('[data-tbtmg-create]');
		var libbar = root.querySelector('[data-tbtmg-libbar]');
		var libbarFilter = root.querySelector('[data-tbtmg-libbar-filter]');
		var searchClear = root.querySelector('[data-tbtmg-search-clear]');
		var summary = root.querySelector('[data-tbtmg-summary]');
		var summaryText = root.querySelector('[data-tbtmg-summary-text]');
		/*
		 * The generator URL travels on the markup rather than in config: the
		 * bundle is localised once, before any shortcode has run, so a
		 * per-instance attribute cannot reach it. config.generatorUrl stays the
		 * fallback — it carries the filter and the current-page default, which
		 * is what a page with no attributes set has always used.
		 */
		var generatorUrl = root.getAttribute('data-tbtmg-generator-url') || config.generatorUrl || '';
		/*
		 * allTotal is the library's own size, which the summary counts against.
		 * The server seeds it so the first paint is right; every unfiltered load
		 * refreshes it afterwards.
		 */
		var state = {
			page: 1,
			search: '',
			level: '',
			totalPages: 1,
			allTotal: parseInt(libbar ? libbar.getAttribute('data-tbtmg-total') : '', 10) || 0
		};
		var searchTimer = null;

		function filtering() {
			return state.search !== '' || state.level !== '';
		}

		/*
		 * An empty library has nothing to search, so it shows its title and the
		 * Create button alone. The bar's joining lines are CSS-only.
		 */
		function setEmpty(flag) {
			if (libbar) {
				libbar.classList.toggle('is-empty', flag);
			}
			if (libbarFilter) {
				libbarFilter.hidden = flag;
			}
		}

		function resetButton() {
			var button = el('button', 'tbtmg-libbar__link', t('clearFilters'));
			button.type = 'button';
			button.setAttribute('data-tbtmg-reset', '');
			return button;
		}

		function renderSummary(shown) {
			if (!summary || !summaryText) {
				return;
			}

			if (!filtering()) {
				summary.hidden = true;
				return;
			}

			summaryText.textContent = sprintf(t('filterOf'), [
				shown,
				state.allTotal,
				state.allTotal === 1 ? t('gameOne') : t('gameMany')
			]);
			summary.hidden = false;
		}

		function syncClear() {
			if (searchClear && search) {
				searchClear.hidden = search.value === '';
			}
		}

		// Used where the teacher has already made the choice explicit — the
		// clear button, Escape, Clear filters — so there is nothing to wait for.
		function runSearch() {
			window.clearTimeout(searchTimer);
			state.search = search ? search.value.trim() : '';
			state.page = 1;
			load();
		}

		function editUrl(game) {
			return appendGameId(generatorUrl || window.location.href, game.id);
		}

		function row(game) {
			var item = el('article', 'tbtmg-game-row');
			var main = el('div', 'tbtmg-game-row__main');
			var meta = el('p', 'tbtmg-game-row__meta');
			var actions = el('div', 'tbtmg-game-row__actions');
			var share = el('div', 'tbtmg-game-row__share');
			var badge = el(
				'span',
				'tbtmg-badge ' + (game.status === 'publish' ? 'tbtmg-badge--published' : 'tbtmg-badge--draft'),
				game.status === 'publish' ? t('published') : t('draft')
			);

			main.append(el('h3', 'tbtmg-game-row__title', game.title));
			meta.append(badge);

			// An unlevelled game says nothing rather than wearing an empty chip.
			if (game.level) {
				meta.append(el('span', 'tbtmg-badge tbtmg-badge--level', game.level));
			}

			meta.append(
				el('span', 'tbtmg-game-row__pairs', sprintf(t('pairCount'), [game.pair_count, config.minPairs, config.maxPairs])),
				el('span', 'tbtmg-game-row__date', sprintf(t('modified'), [formatDate(game.modified)]))
			);
			main.append(meta);

			/*
			 * Published games only. A draft has no working public URL —
			 * get_permalink() on a draft returns an address that 404s for a
			 * student and for the teacher alike — which is the same reason the
			 * share panel refuses to build one.
			 */
			var open = null;
			if (game.status === 'publish' && game.permalink) {
				open = el('a', 'tbtmg-button tbtmg-button--small', t('open'));
				open.href = game.permalink;
				open.target = '_blank';
				open.rel = 'noopener';
				open.setAttribute('aria-label', sprintf(t('openNewTab'), [game.title]));
			}

			var edit = el('a', 'tbtmg-button tbtmg-button--small', t('edit'));
			edit.href = editUrl(game);

			var shareButton = el('button', 'tbtmg-button tbtmg-button--small', t('share'));
			var duplicateButton = el('button', 'tbtmg-button tbtmg-button--small', t('duplicate'));
			var deleteButton = el('button', 'tbtmg-button tbtmg-button--small tbtmg-button--danger', t('delete'));

			[shareButton, duplicateButton, deleteButton].forEach(function (button) {
				button.type = 'button';
			});

			share.hidden = true;
			shareButton.setAttribute('aria-expanded', 'false');
			shareButton.addEventListener('click', function () {
				var opening = share.hidden;
				if (opening) {
					// Built lazily on first expand.
					share.replaceChildren(buildShare(game));
				}
				share.hidden = !opening;
				shareButton.setAttribute('aria-expanded', opening ? 'true' : 'false');
			});

			duplicateButton.addEventListener('click', function () {
				duplicateButton.disabled = true;
				request(config.restBase + '/' + game.id + '/duplicate', { method: 'POST' }).then(function () {
					notify(root, t('duplicated'));
					// The copy is in the library whether or not this filter shows it.
					state.allTotal += 1;
					load();
				}).catch(function (error) {
					notify(root, messageFor(error), true);
					duplicateButton.disabled = false;
				});
			});

			deleteButton.addEventListener('click', function () {
				if (!window.confirm(t('confirmDelete'))) {
					return;
				}
				deleteButton.disabled = true;
				request(config.restBase + '/' + game.id, { method: 'DELETE' }).then(function () {
					notify(root, t('deleted'));
					state.allTotal = Math.max(0, state.allTotal - 1);
					load();
				}).catch(function (error) {
					notify(root, messageFor(error), true);
					deleteButton.disabled = false;
				});
			});

			actions.append.apply(actions, [open, edit, shareButton, duplicateButton, deleteButton].filter(Boolean));
			item.append(main, actions, share);
			return item;
		}

		function renderPagination() {
			if (!pagination) {
				return;
			}

			pagination.replaceChildren();
			if (state.totalPages < 2) {
				pagination.hidden = true;
				return;
			}

			var previous = el('button', 'tbtmg-button tbtmg-button--small', t('prevPage'));
			var next = el('button', 'tbtmg-button tbtmg-button--small', t('nextPage'));
			previous.type = 'button';
			next.type = 'button';
			previous.disabled = state.page <= 1;
			next.disabled = state.page >= state.totalPages;

			previous.addEventListener('click', function () {
				state.page -= 1;
				load();
			});
			next.addEventListener('click', function () {
				state.page += 1;
				load();
			});

			pagination.append(previous, el('span', 'tbtmg-pagination__label', sprintf(t('pageOf'), [state.page, state.totalPages])), next);
			pagination.hidden = false;
		}

		function load() {
			list.setAttribute('aria-busy', 'true');
			list.replaceChildren(el('p', 'tbtmg-hint', t('loading')));

			var url = config.restBase + '?page=' + state.page + '&per_page=20&search=' + encodeURIComponent(state.search) +
				'&level=' + encodeURIComponent(state.level);

			request(url).then(function (response) {
				var items = response.items || [];
				var total = typeof response.total === 'number' ? response.total : items.length;
				state.totalPages = response.total_pages || 1;

				// A deletion can empty the last page; step back rather than
				// leaving the teacher staring at nothing.
				if (!items.length && state.page > 1) {
					state.page -= 1;
					load();
					return;
				}

				// An unfiltered load is the only honest measure of the library.
				if (!filtering()) {
					state.allTotal = total;
					setEmpty(state.allTotal === 0);
				}

				list.replaceChildren();
				if (!items.length) {
					var hint = el('p', 'tbtmg-hint', filtering() ? t('emptySearch') : t('empty'));
					if (filtering()) {
						hint.append(resetButton());
					}
					list.append(hint);
				} else {
					items.forEach(function (game) {
						list.append(row(game));
					});
				}

				renderSummary(total);
				renderPagination();
			}).catch(function (error) {
				list.replaceChildren();
				notify(root, messageFor(error), true);
			}).then(function () {
				list.setAttribute('aria-busy', 'false');
			});
		}

		if (search) {
			search.addEventListener('input', function () {
				// The button tracks the field; only the round trip is debounced.
				syncClear();
				window.clearTimeout(searchTimer);
				searchTimer = window.setTimeout(function () {
					state.search = search.value.trim();
					state.page = 1;
					load();
				}, 300);
			});

			search.addEventListener('keydown', function (event) {
				// With the field already empty, Escape belongs to whatever is
				// listening further up — a Divi overlay, the browser.
				if (event.key !== 'Escape' || search.value === '') {
					return;
				}

				event.preventDefault();
				search.value = '';
				syncClear();
				runSearch();
			});

			syncClear();
		}

		if (searchClear) {
			searchClear.addEventListener('click', function () {
				search.value = '';
				syncClear();
				runSearch();
				search.focus();
			});
		}

		/*
		 * Delegated: one of these buttons sits in the summary line, another is
		 * built into the no-matches hint on every load.
		 */
		root.addEventListener('click', function (event) {
			var target = event.target;
			if (!target || typeof target.closest !== 'function' || !target.closest('[data-tbtmg-reset]')) {
				return;
			}

			if (search) {
				search.value = '';
				syncClear();
			}
			if (levelFilter) {
				levelFilter.value = '';
				levelFilter.classList.remove('is-set');
			}

			window.clearTimeout(searchTimer);
			state.search = '';
			state.level = '';
			state.page = 1;
			load();

			if (search) {
				search.focus();
			}
		});

		/*
		 * The button is only rendered when the server resolved a generator URL,
		 * so there is always somewhere for a new game to land.
		 */
		if (createButton && generatorUrl) {
			createButton.addEventListener('click', function () {
				openCreateDialog({ opener: createButton, generatorUrl: generatorUrl });
			});
		}

		if (levelFilter) {
			// A select fires once per choice, so there is nothing to debounce.
			levelFilter.addEventListener('change', function () {
				state.level = levelFilter.value;
				levelFilter.classList.toggle('is-set', state.level !== '');
				state.page = 1;
				load();
			});
		}

		bindSearchShortcut();
		load();
	}

	var slashBound = false;

	/**
	 * "/" focuses the first visible library search on the page.
	 *
	 * Bound once per page rather than once per library: two libraries on one
	 * page would otherwise race to claim the same keystroke.
	 */
	function bindSearchShortcut() {
		if (slashBound) {
			return;
		}
		slashBound = true;

		document.addEventListener('keydown', function (event) {
			if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) {
				return;
			}

			// The create dialog owns the keyboard while it is open.
			if (document.querySelector('.tbtmg-modal')) {
				return;
			}

			var active = document.activeElement;
			if (active && (active.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) {
				return;
			}

			// An empty library hides its search; there is nothing to focus.
			var field = Array.prototype.filter.call(
				document.querySelectorAll('[data-tbtmg-search]'),
				function (node) {
					return node.offsetParent !== null;
				}
			)[0];

			if (!field) {
				return;
			}

			event.preventDefault();
			field.focus();
		});
	}

	/**
	 * Collapsible panels, shared by both tools.
	 */
	function initPanels(root) {
		root.querySelectorAll('.tbtmg-panel__toggle').forEach(function (toggle) {
			toggle.addEventListener('click', function () {
				var panel = toggle.closest('[data-tbtmg-panel]');
				var body = document.getElementById(toggle.getAttribute('aria-controls'));
				var open = toggle.getAttribute('aria-expanded') === 'true';

				toggle.setAttribute('aria-expanded', open ? 'false' : 'true');
				if (panel) {
					panel.classList.toggle('is-open', !open);
				}
				if (body) {
					body.hidden = open;
				}
			});
		});
	}

	function initialise() {
		document.querySelectorAll('[data-tbtmg-tool]:not([data-tbtmg-ready])').forEach(function (root) {
			root.dataset.tbtmgReady = 'true';
			initPanels(root);

			if (root.getAttribute('data-tbtmg-tool') === 'generator') {
				initGenerator(root);
			} else {
				initLibrary(root);
			}
		});
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', initialise);
	} else {
		initialise();
	}
})();
