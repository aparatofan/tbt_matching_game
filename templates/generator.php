<?php
/**
 * Front-end generator tool.
 *
 * Available variables: $game_id, $data, $status, $permalink, $can_generate, $denied, $hero,
 * $library_url.
 *
 * @package TBT_Matching_Games
 */

namespace TBT\MatchingGames;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$tbtmg_uid = 'tbtmg-gen-' . wp_unique_id();

/*
 * Stages are numbered as they are rendered, so a teacher without generation
 * rights sees Stage 1, 2 rather than a gap where the AI stage would have been.
 * The game title belongs to whichever stage comes first, for the same reason.
 */
$tbtmg_stage = 0;

/*
 * An existing game opens on the level it was generated at; a new one opens on
 * the last band this teacher used, or B1. A game saved before this release has
 * no stored level, which is why normalise() is used rather than sanitize(): an
 * empty value must fall through to the teacher's own default, not silently
 * become B1.
 */
$tbtmg_level_initial = Levels::normalise( $data['level'] ?? '' );
if ( '' === $tbtmg_level_initial ) {
	$tbtmg_level_initial = Levels::initial_band( get_current_user_id() );
}
$tbtmg_level_names = Levels::band_names();

/*
 * The resolved library URL travels on the markup rather than in the localised
 * config: the bundle is localised once, before any shortcode has run.
 */
$tbtmg_library_url = isset( $library_url ) ? (string) $library_url : '';
?>
<div class="tbt tbt-tool tbtmg-tool tbtmg-generator" data-tbtmg-tool="generator" data-tbtmg-game-id="<?php echo esc_attr( (string) $game_id ); ?>" data-tbtmg-library-url="<?php echo esc_url( $tbtmg_library_url ); ?>" data-tbtmg-status="<?php echo esc_attr( (string) $status ); ?>" data-tbtmg-permalink="<?php echo esc_url( ( $game_id && 'publish' === $status ) ? (string) $permalink : '' ); ?>" data-tbtmg-preview-url="<?php echo esc_url( $game_id ? (string) get_preview_post_link( $game_id ) : '' ); ?>" data-tbtmg-shortcode="<?php echo esc_attr( $game_id ? sprintf( '[tbt_matching_game id="%d"]', $game_id ) : '' ); ?>">

	<?php
	/*
	 * Above the hero, not inside it: the hero says what this game is, and the
	 * way out of the page is chrome rather than part of that statement. With no
	 * library URL resolved there is nothing to link to, and browser history is
	 * not a substitute — the teacher may have arrived here from anywhere.
	 */
	?>
	<?php if ( '' !== $tbtmg_library_url ) : ?>
		<p class="tbtmg-backlink">
			<a class="tbtmg-backlink__link" href="<?php echo esc_url( $tbtmg_library_url ); ?>">
				<span class="tbtmg-backlink__arrow" aria-hidden="true">&#8592;</span>
				<?php esc_html_e( 'Back to library', 'tbt-matching-games' ); ?>
			</a>
		</p>
	<?php endif; ?>

	<?php require TBTMG_DIR . 'templates/tool-hero.php'; ?>

	<?php if ( ! empty( $denied ) ) : ?>
		<p class="tbtmg-notice tbtmg-notice--error"><?php esc_html_e( 'That game belongs to another teacher, so a new game was started instead.', 'tbt-matching-games' ); ?></p>
	<?php endif; ?>

	<div class="tbtmg-notice" data-tbtmg-notice role="status" aria-live="polite" hidden></div>

	<?php if ( ! empty( $can_generate ) ) : ?>
	<?php $tbtmg_stage++; ?>
	<section class="tbtmg-panel is-open" data-tbtmg-panel>
		<h2 class="tbtmg-panel__heading">
			<button type="button" class="tbtmg-panel__toggle" aria-expanded="true" aria-controls="<?php echo esc_attr( $tbtmg_uid ); ?>-generator">
				<span class="tbtmg-panel__stage">
					<?php
					printf(
						/* translators: %d: stage number. */
						esc_html__( 'Stage %d:', 'tbt-matching-games' ),
						(int) $tbtmg_stage
					);
					?>
				</span>
				<span class="tbtmg-panel__name"><?php esc_html_e( 'Create the game', 'tbt-matching-games' ); ?></span>
				<span class="tbtmg-panel__chevron" aria-hidden="true"></span>
			</button>
		</h2>
		<div class="tbtmg-panel__body" id="<?php echo esc_attr( $tbtmg_uid ); ?>-generator">
			<p class="tbtmg-hint"><?php esc_html_e( 'Name the game, then describe what it should test.', 'tbt-matching-games' ); ?></p>

			<div class="tbtmg-field">
				<label for="<?php echo esc_attr( $tbtmg_uid ); ?>-title"><?php esc_html_e( 'Game title', 'tbt-matching-games' ); ?></label>
				<input
					type="text"
					id="<?php echo esc_attr( $tbtmg_uid ); ?>-title"
					data-tbtmg-field="title"
					maxlength="<?php echo esc_attr( (string) Game_Validator::TITLE_MAX ); ?>"
					placeholder="<?php esc_attr_e( 'Example: Reporting verbs — B2', 'tbt-matching-games' ); ?>"
					value="<?php echo esc_attr( $game_id ? $data['title'] : '' ); ?>"
				>
			</div>

			<div class="tbtmg-field">
				<label for="<?php echo esc_attr( $tbtmg_uid ); ?>-topic"><?php esc_html_e( 'Topic', 'tbt-matching-games' ); ?></label>
				<textarea id="<?php echo esc_attr( $tbtmg_uid ); ?>-topic" data-tbtmg-generator="topic" rows="2" maxlength="500" placeholder="<?php esc_attr_e( 'Example: Reporting verbs, B2/C1', 'tbt-matching-games' ); ?>"><?php echo esc_textarea( $data['topic'] ); ?></textarea>
			</div>
			<div class="tbtmg-field tbtmg-field--narrow">
				<label for="<?php echo esc_attr( $tbtmg_uid ); ?>-count"><?php esc_html_e( 'Number of pairs', 'tbt-matching-games' ); ?></label>
				<select id="<?php echo esc_attr( $tbtmg_uid ); ?>-count" data-tbtmg-generator="count">
					<?php
					$tbtmg_selected = count( $data['pairs'] ) >= Game_Validator::MIN_PAIRS ? count( $data['pairs'] ) : 6;
					for ( $tbtmg_count = Game_Validator::MIN_PAIRS; $tbtmg_count <= Game_Validator::MAX_PAIRS; $tbtmg_count++ ) :
						?>
						<option value="<?php echo esc_attr( (string) $tbtmg_count ); ?>" <?php selected( $tbtmg_selected, $tbtmg_count ); ?>><?php echo esc_html( (string) $tbtmg_count ); ?></option>
					<?php endfor; ?>
				</select>
			</div>
			<?php
			/*
			 * Real radios, visually hidden and wrapped in labels: arrow-key
			 * navigation, the roving tab stop and the reading order come from
			 * the browser rather than from JS. Divs with click handlers would
			 * look identical and be unreachable from a keyboard.
			 */
			?>
			<fieldset class="tbtmg-levels" data-tbtmg-levels>
				<legend class="tbtmg-levels__legend"><?php esc_html_e( 'Choose the language level.', 'tbt-matching-games' ); ?></legend>
				<div class="tbtmg-levels__grid">
					<?php foreach ( $tbtmg_level_names as $tbtmg_band => $tbtmg_band_name ) : ?>
						<label class="tbtmg-level">
							<input type="radio" class="tbtmg-level__input"
								name="<?php echo esc_attr( $tbtmg_uid ); ?>-level"
								value="<?php echo esc_attr( $tbtmg_band ); ?>"
								<?php checked( $tbtmg_band, $tbtmg_level_initial ); ?>>
							<span class="tbtmg-level__box">
								<span class="tbtmg-level__code"><?php echo esc_html( $tbtmg_band ); ?></span>
								<span class="tbtmg-level__name"><?php echo esc_html( $tbtmg_band_name ); ?></span>
							</span>
						</label>
					<?php endforeach; ?>
				</div>
			</fieldset>
			<div class="tbtmg-field">
				<label for="<?php echo esc_attr( $tbtmg_uid ); ?>-instructions"><?php esc_html_e( 'Additional instructions', 'tbt-matching-games' ); ?></label>
				<textarea id="<?php echo esc_attr( $tbtmg_uid ); ?>-instructions" data-tbtmg-generator="instructions" rows="3" maxlength="1500" placeholder="<?php esc_attr_e( 'Example: Left side: direct speech. Right side: reported speech. British English.', 'tbt-matching-games' ); ?>"></textarea>
			</div>
			<div class="tbtmg-actions">
				<button type="button" class="tbtmg-button tbtmg-button--primary" data-tbtmg-generate><?php esc_html_e( 'Generate game', 'tbt-matching-games' ); ?></button>
				<span class="tbtmg-status" data-tbtmg-generate-status role="status" aria-live="polite"></span>
			</div>
		</div>
	</section>
	<?php endif; ?>

	<?php $tbtmg_stage++; ?>
	<section class="tbtmg-panel" data-tbtmg-panel>
		<h2 class="tbtmg-panel__heading">
			<button type="button" class="tbtmg-panel__toggle" aria-expanded="false" aria-controls="<?php echo esc_attr( $tbtmg_uid ); ?>-wording">
				<span class="tbtmg-panel__stage">
					<?php
					printf(
						/* translators: %d: stage number. */
						esc_html__( 'Stage %d:', 'tbt-matching-games' ),
						(int) $tbtmg_stage
					);
					?>
				</span>
				<span class="tbtmg-panel__name"><?php esc_html_e( 'Wording', 'tbt-matching-games' ); ?></span>
				<span class="tbtmg-panel__chevron" aria-hidden="true"></span>
			</button>
		</h2>
		<div class="tbtmg-panel__body" id="<?php echo esc_attr( $tbtmg_uid ); ?>-wording" hidden>
			<p class="tbtmg-hint"><?php esc_html_e( 'Change or edit the texts that appear on the game.', 'tbt-matching-games' ); ?></p>
			<?php if ( empty( $can_generate ) ) : ?>
				<div class="tbtmg-field">
					<label for="<?php echo esc_attr( $tbtmg_uid ); ?>-title"><?php esc_html_e( 'Game title', 'tbt-matching-games' ); ?></label>
					<input
						type="text"
						id="<?php echo esc_attr( $tbtmg_uid ); ?>-title"
						data-tbtmg-field="title"
						maxlength="<?php echo esc_attr( (string) Game_Validator::TITLE_MAX ); ?>"
						placeholder="<?php esc_attr_e( 'Example: Reporting verbs — B2', 'tbt-matching-games' ); ?>"
						value="<?php echo esc_attr( $game_id ? $data['title'] : '' ); ?>"
					>
				</div>
				<?php
				/*
				 * Without the picker there is nothing for currentLevel() to read,
				 * so a teacher who cannot generate would wipe the stored level
				 * simply by saving. This carries it back unchanged.
				 */
				?>
				<input type="hidden" data-tbtmg-field="level" value="<?php echo esc_attr( Levels::normalise( $data['level'] ?? '' ) ); ?>">
			<?php endif; ?>
			<?php
			$tbtmg_fields = array(
				'topic'              => array( __( 'Topic', 'tbt-matching-games' ), 'textarea', 500 ),
				'eyebrow'            => array( __( 'Eyebrow / category label', 'tbt-matching-games' ), 'text', Game_Validator::EYEBROW_MAX ),
				'instructions'       => array( __( 'Student instructions', 'tbt-matching-games' ), 'textarea', 1000 ),
				'left_column_title'  => array( __( 'Left-column title', 'tbt-matching-games' ), 'text', 100 ),
				'right_column_title' => array( __( 'Right-column title', 'tbt-matching-games' ), 'text', 100 ),
				'completion_title'   => array( __( 'Completion heading', 'tbt-matching-games' ), 'text', 300 ),
				'completion_message' => array( __( 'Completion message', 'tbt-matching-games' ), 'textarea', 300 ),
			);

			foreach ( $tbtmg_fields as $tbtmg_key => $tbtmg_field ) :
				list( $tbtmg_label, $tbtmg_type, $tbtmg_max ) = $tbtmg_field;
				$tbtmg_id = $tbtmg_uid . '-' . str_replace( '_', '-', $tbtmg_key );
				?>
				<div class="tbtmg-field">
					<label for="<?php echo esc_attr( $tbtmg_id ); ?>"><?php echo esc_html( $tbtmg_label ); ?></label>
					<?php if ( 'textarea' === $tbtmg_type ) : ?>
						<textarea id="<?php echo esc_attr( $tbtmg_id ); ?>" data-tbtmg-field="<?php echo esc_attr( $tbtmg_key ); ?>" rows="2" maxlength="<?php echo esc_attr( (string) $tbtmg_max ); ?>"><?php echo esc_textarea( $data[ $tbtmg_key ] ); ?></textarea>
					<?php else : ?>
						<input type="text" id="<?php echo esc_attr( $tbtmg_id ); ?>" data-tbtmg-field="<?php echo esc_attr( $tbtmg_key ); ?>" maxlength="<?php echo esc_attr( (string) $tbtmg_max ); ?>" value="<?php echo esc_attr( $data[ $tbtmg_key ] ); ?>">
					<?php endif; ?>
				</div>
			<?php endforeach; ?>
		</div>
	</section>

	<?php $tbtmg_stage++; ?>
	<section class="tbtmg-panel" data-tbtmg-panel>
		<h2 class="tbtmg-panel__heading">
			<button type="button" class="tbtmg-panel__toggle" aria-expanded="false" aria-controls="<?php echo esc_attr( $tbtmg_uid ); ?>-pairs">
				<span class="tbtmg-panel__stage">
					<?php
					printf(
						/* translators: %d: stage number. */
						esc_html__( 'Stage %d:', 'tbt-matching-games' ),
						(int) $tbtmg_stage
					);
					?>
				</span>
				<span class="tbtmg-panel__name"><?php esc_html_e( 'Pairs', 'tbt-matching-games' ); ?></span>
				<span class="tbtmg-panel__count" data-tbtmg-pair-count></span>
				<span class="tbtmg-panel__chevron" aria-hidden="true"></span>
			</button>
		</h2>
		<div class="tbtmg-panel__body" id="<?php echo esc_attr( $tbtmg_uid ); ?>-pairs" hidden>
			<p class="tbtmg-hint"><?php esc_html_e( 'Every item needs one unambiguous partner. You can edit all generated text before saving.', 'tbt-matching-games' ); ?></p>
			<div class="tbtmg-pair-validation" data-tbtmg-pair-validation role="status" aria-live="polite"></div>
			<ol class="tbtmg-pairs" data-tbtmg-pairs></ol>
			<div class="tbtmg-actions">
				<button type="button" class="tbtmg-button" data-tbtmg-add-pair><?php esc_html_e( 'Add pair', 'tbt-matching-games' ); ?></button>
				<button type="button" class="tbtmg-button" data-tbtmg-import-toggle aria-expanded="false" aria-controls="<?php echo esc_attr( $tbtmg_uid ); ?>-import"><?php esc_html_e( 'Import pairs', 'tbt-matching-games' ); ?></button>
				<span class="tbtmg-status" data-tbtmg-import-status role="status" aria-live="polite"></span>
			</div>

			<?php
			/*
			 * Bulk entry for pairs the teacher already has: one pair per line,
			 * the two sides split by | or by a tab, which is what two columns
			 * copied from Excel or Google Sheets paste as. Parsed in tools.js;
			 * the result lands in the editor above, so nothing is saved until
			 * the teacher saves as usual.
			 */
			?>
			<div class="tbtmg-import" id="<?php echo esc_attr( $tbtmg_uid ); ?>-import" data-tbtmg-import hidden>
				<div class="tbtmg-field">
					<label for="<?php echo esc_attr( $tbtmg_uid ); ?>-import-text"><?php esc_html_e( 'Paste your pairs', 'tbt-matching-games' ); ?></label>
					<p class="tbtmg-hint">
						<?php
						printf(
							/* translators: %d: maximum number of pairs. */
							esc_html__( 'One pair per line: left side | right side. You can also paste two columns from Excel or Google Sheets. A game holds up to %d pairs.', 'tbt-matching-games' ),
							(int) Game_Validator::MAX_PAIRS
						);
						?>
					</p>
					<textarea id="<?php echo esc_attr( $tbtmg_uid ); ?>-import-text" class="tbtmg-import__text" data-tbtmg-import-text rows="8" placeholder="<?php echo esc_attr( "carry on | to continue doing something\nset up | to start a company or an organisation\nput off | to move something to a later time" ); ?>"></textarea>
				</div>
				<label class="tbtmg-import__replace" data-tbtmg-import-replace-row hidden>
					<input type="checkbox" data-tbtmg-import-replace>
					<?php esc_html_e( 'Replace the current pairs', 'tbt-matching-games' ); ?>
				</label>
				<div class="tbtmg-actions">
					<button type="button" class="tbtmg-button tbtmg-button--primary" data-tbtmg-import-apply><?php esc_html_e( 'Import', 'tbt-matching-games' ); ?></button>
					<button type="button" class="tbtmg-button" data-tbtmg-import-cancel><?php esc_html_e( 'Cancel', 'tbt-matching-games' ); ?></button>
				</div>
			</div>
		</div>
	</section>

	<?php
	/*
	 * The last stage follows docs/APPROVE-AND-SHARE-STANDARD.md, with
	 * Translation Drill as the reference. It is always open: no toggle and no
	 * chevron, because the save buttons must never be folded away. tools.js
	 * sets every text and visibility from the saved state; this markup is the
	 * starting point it redraws.
	 */
	$tbtmg_stage++;
	$tbtmg_published = $game_id && 'publish' === $status;
	if ( ! $game_id ) {
		$tbtmg_state_line = __( 'Not saved yet.', 'tbt-matching-games' );
	} elseif ( $tbtmg_published ) {
		$tbtmg_state_line = __( 'Published — students with the link can play.', 'tbt-matching-games' );
	} else {
		$tbtmg_state_line = __( 'Draft — students cannot open it yet.', 'tbt-matching-games' );
	}
	?>
	<section class="tbtmg-panel tbtmg-panel--static is-open">
		<h2 class="tbtmg-panel__heading tbtmg-panel__heading--static">
			<span class="tbtmg-panel__stage">
				<?php
				printf(
					/* translators: %d: stage number. */
					esc_html__( 'Stage %d:', 'tbt-matching-games' ),
					(int) $tbtmg_stage
				);
				?>
			</span>
			<span class="tbtmg-panel__name"><?php esc_html_e( 'Approve and share', 'tbt-matching-games' ); ?></span>
		</h2>
		<div class="tbtmg-panel__body">
			<p class="tbtmg-stage-sub" data-tbtmg-state-line><?php echo esc_html( $tbtmg_state_line ); ?></p>

			<div class="tbtmg-save-row">
				<button type="button" class="tbtmg-btn tbtmg-btn--ghost" data-tbtmg-draft <?php echo $tbtmg_published ? 'hidden' : ''; ?>><?php esc_html_e( 'Save draft', 'tbt-matching-games' ); ?></button>
				<a class="tbtmg-btn tbtmg-btn--ghost" data-tbtmg-preview href="#" target="_blank" rel="noopener" hidden><?php esc_html_e( 'Preview as a student', 'tbt-matching-games' ); ?></a>
				<button type="button" class="tbtmg-btn tbtmg-btn--primary" data-tbtmg-save><?php echo $tbtmg_published ? esc_html__( 'Save changes', 'tbt-matching-games' ) : esc_html__( 'Approve and publish', 'tbt-matching-games' ); ?></button>
				<button type="button" class="tbtmg-linkbtn" data-tbtmg-unpublish <?php echo $tbtmg_published ? '' : 'hidden'; ?>><?php esc_html_e( 'Back to draft', 'tbt-matching-games' ); ?></button>
			</div>
			<p class="tbtmg-saved-msg" data-tbtmg-save-status role="status" aria-live="polite"></p>

			<div class="tbtmg-share" data-tbtmg-share hidden></div>
		</div>
	</section>

	<?php
	/*
	 * Below the stage, not inside it: starting the next game ends the whole
	 * flow. Shown with the share panel; tools.js points it at the generator
	 * with no game id.
	 */
	?>
	<div class="tbtmg-another-row" data-tbtmg-another-row hidden>
		<a class="tbtmg-btn tbtmg-btn--primary" data-tbtmg-another href="#"><?php esc_html_e( 'Create another game', 'tbt-matching-games' ); ?></a>
	</div>

	<?php
	/*
	 * Drafts only, last on the page. Deleting a published game is the
	 * library's job, where the teacher can see what they are removing from the
	 * whole collection; this is here to undo an abandoned creation. Rendered
	 * whenever a library page is set, and shown by tools.js for a saved draft,
	 * so it appears after Back to draft too. Without a library URL it does not
	 * render: discarding the game being edited with nowhere to go would leave
	 * the teacher on a page about a game that no longer exists.
	 */
	?>
	<?php if ( '' !== $tbtmg_library_url ) : ?>
		<div class="tbtmg-actions tbtmg-actions--discard" data-tbtmg-discard-row <?php echo ( $game_id && 'draft' === $status ) ? '' : 'hidden'; ?>>
			<button type="button" class="tbtmg-button tbtmg-button--danger" data-tbtmg-discard><?php esc_html_e( 'Discard game', 'tbt-matching-games' ); ?></button>
			<span class="tbtmg-status" data-tbtmg-discard-status role="status" aria-live="polite"></span>
		</div>
	<?php endif; ?>

	<script type="application/json" data-tbtmg-initial-pairs><?php echo wp_json_encode( $game_id ? array_values( $data['pairs'] ) : array(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></script>
</div>
