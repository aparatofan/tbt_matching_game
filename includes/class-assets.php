<?php
/**
 * Asset registration and loading.
 *
 * @package TBT_Matching_Games
 */

namespace TBT\MatchingGames;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Assets {
	private bool $registered = false;
	private bool $tools_localised = false;
	private bool $game_localised = false;

	/**
	 * Register hooks.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_action( 'wp_enqueue_scripts', array( $this, 'register' ), 5 );
		add_action( 'wp_enqueue_scripts', array( $this, 'maybe_enqueue_early' ), 20 );
	}

	/**
	 * Register front-end assets.
	 *
	 * @return void
	 */
	public function register(): void {
		if ( $this->registered ) {
			return;
		}

		$this->registered = true;
		wp_register_style(
			'tbtmg-fonts',
			// Roboto carries the interface type required by Style Book §3. It is
			// added to the request the plugin already makes rather than enqueued
			// separately, so this costs no extra round trip.
			'https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&family=Roboto+Mono:wght@700&family=Roboto+Slab:wght@400;500;600;700;800&display=swap',
			array(),
			null
		);
		// 'tbt-tokens' is a hard dependency: game.css consumes the canonical
		// vocabulary directly and no longer carries local --tbtmg-* copies.
		wp_register_style( 'tbtmg-game', TBTMG_URL . 'assets/css/game.css', array( 'tbtmg-fonts', 'tbt-tokens' ), TBTMG_VERSION );
		wp_register_script( 'tbtmg-game', TBTMG_URL . 'assets/js/game.js', array(), TBTMG_VERSION, true );

		// The teaching tools are a separate surface from the playable game and
		// never load admin.css / admin.js, which are styled for wp-admin.
		//
		// 'tbt-tokens' is a hard dependency so the shared vocabulary is always
		// parsed before this sheet, whatever order WordPress prints in. The
		// handle need not exist yet at registration time — WordPress resolves
		// dependencies when it prints — but it must exist by then, which is
		// what ensure_shared_styles() guarantees.
		wp_register_style( 'tbtmg-tools', TBTMG_URL . 'assets/css/tools.css', array( 'tbtmg-fonts', 'tbt-tokens' ), TBTMG_VERSION );
		// The bundled qrcodejs (MIT), the same file Translation Drill uses. It
		// draws the share panel's QR code in the browser; nothing is fetched
		// from outside. Without it the QR code is hidden and the link works.
		wp_register_script( 'tbtmg-qrcode', TBTMG_URL . 'assets/js/lib/qrcode.min.js', array(), TBTMG_VERSION, true );
		wp_register_script( 'tbtmg-tools', TBTMG_URL . 'assets/js/tools.js', array( 'tbtmg-qrcode' ), TBTMG_VERSION, true );
	}

	/**
	 * Enqueue before wp_head for predictable standalone and standard-shortcode use.
	 *
	 * @return void
	 */
	public function maybe_enqueue_early(): void {
		if ( is_singular( Post_Type::POST_TYPE ) ) {
			$this->enqueue_game();
			return;
		}

		if ( ! is_singular() ) {
			return;
		}

		$post = get_queried_object();
		if ( ! $post instanceof \WP_Post ) {
			return;
		}

		if ( has_shortcode( $post->post_content, 'tbt_matching_game' ) ) {
			$this->enqueue_game();
		}

		$has_generator = has_shortcode( $post->post_content, Tools_Shortcode::GENERATOR_SHORTCODE );
		$has_library   = has_shortcode( $post->post_content, Tools_Shortcode::LIBRARY_SHORTCODE );

		// Nothing to load for a visitor who will only be shown the gate.
		if ( ( $has_generator || $has_library ) && Access::can_use_tools() ) {
			$this->enqueue_tools();
		}
	}

	/**
	 * Enqueue front-end assets when a game is rendered.
	 *
	 * @return void
	 */
	public function enqueue_game(): void {
		$this->register();
		$this->ensure_shared_styles();
		wp_enqueue_style( 'tbtmg-game' );
		wp_enqueue_script( 'tbtmg-game' );

		/*
		 * The live-progress routes belong to TBT Notes, which is an optional
		 * integration: checked by class, not by plugin file. With Notes inactive
		 * these keys are absent, the player reports nothing, and the game behaves
		 * exactly as it did up to and including 0.8.2.
		 *
		 * The nonce is scoped to the learner's own completion — the route takes the
		 * user from the session and resolves their class server-side — so the token
		 * on a learner's page cannot be turned into a write about anyone else.
		 *
		 * The endpoint is page-level, so it is declared once. wp_localize_script()
		 * prepends to the handle's existing data rather than replacing it, and
		 * enqueue_game() runs again for every game rendered, so without the guard a
		 * three-game lesson would print three identical declarations.
		 */
		if ( ! $this->game_localised ) {
			$this->game_localised = true;

			$activity = array();
			if ( is_user_logged_in() && class_exists( 'TBT_Notes_Activity_REST' ) && defined( 'TBT_NOTES_REST_NAMESPACE' ) ) {
				$activity = array(
					'activityBase'  => esc_url_raw( rest_url( TBT_NOTES_REST_NAMESPACE . '/activity' ) ),
					'activityNonce' => wp_create_nonce( 'wp_rest' ),
				);
			}

			wp_localize_script( 'tbtmg-game', 'TBTMGGame', $activity );
		}

		/*
		 * The tree mark's stylesheet is Hub's, under the handle 'tbt-tree'. It is
		 * enqueued here rather than left to the shortcode because the shortcode
		 * runs during template render, after wp_head has printed: the stylesheet
		 * would then land in the footer and the leaves, which take their fill
		 * from that file, would flash black first.
		 *
		 * It is deliberately NOT declared as a dependency of 'tbtmg-game'. An
		 * unregistered dependency makes WordPress skip the dependent stylesheet
		 * entirely, so a deactivated Hub would take the whole game surface down
		 * rather than just the mark.
		 */
		if ( wp_style_is( 'tbt-tree', 'registered' ) ) {
			wp_enqueue_style( 'tbt-tree' );
		}

		// Shortcodes inserted by page builders may be discovered after wp_head.
		if ( did_action( 'wp_head' ) && ! wp_style_is( 'tbtmg-game', 'done' ) ) {
			wp_print_styles( 'tbtmg-game' );
		}
	}

	/**
	 * Enqueue the front-end teaching tools bundle.
	 *
	 * Idempotent: both shortcodes call it, and a page builder can render them
	 * after wp_enqueue_scripts has already run.
	 *
	 * @param int $game_id Game being edited, when the generator knows one.
	 * @return void
	 */
	public function enqueue_tools( int $game_id = 0 ): void {
		$this->register();
		$this->ensure_shared_styles();
		wp_enqueue_style( 'tbtmg-tools' );
		wp_enqueue_script( 'tbtmg-tools' );

		if ( ! $this->tools_localised ) {
			$this->tools_localised = true;
			wp_localize_script( 'tbtmg-tools', 'TBTMGTools', $this->tools_data( $game_id ) );
		}

		if ( did_action( 'wp_head' ) && ! wp_style_is( 'tbtmg-tools', 'done' ) ) {
			wp_print_styles( 'tbtmg-tools' );
		}
	}

	/**
	 * Guarantee that the canonical TBT-Hub token stylesheet is registered.
	 *
	 * TBT-Hub owns 'tbt-tokens' and registers it on wp_enqueue_scripts at
	 * priority 5. If Hub is inactive we register the bundled fallback copy under
	 * **the same handle**, so a later Hub activation replaces it wholesale and no
	 * page can ever load two copies of the vocabulary under different handles.
	 *
	 * Deliberately called from the enqueue_* methods rather than from register(),
	 * which runs at priority 5 itself: at equal priority the winner is plugin
	 * load order, so checking there could register the fallback in the very
	 * request where Hub was about to provide the real thing.
	 *
	 * The earliest caller is enqueue_game() by way of maybe_enqueue_early(), on
	 * wp_enqueue_scripts priority 20. That is still after Hub's priority-5 pass,
	 * so the guard below sees Hub's registration whenever Hub is active and the
	 * fallback is only ever reached when it genuinely is not.
	 *
	 * @return void
	 */
	private function ensure_shared_styles(): void {
		if ( wp_style_is( 'tbt-tokens', 'registered' ) ) {
			return;
		}

		wp_register_style(
			'tbt-tokens',
			TBTMG_URL . 'assets/vendor/tbt/tbt-tokens.css',
			array(),
			$this->asset_version( 'assets/vendor/tbt/tbt-tokens.css' )
		);
	}

	/**
	 * Cache-busting version for a bundled asset.
	 *
	 * The vendored token file changes when it is resynced with Hub, which need
	 * not coincide with a TBTMG_VERSION bump, so its modification time is the
	 * more reliable buster.
	 *
	 * @param string $relative_path Path relative to the plugin directory.
	 * @return string
	 */
	private function asset_version( string $relative_path ): string {
		$mtime = @filemtime( TBTMG_DIR . $relative_path );

		return $mtime ? (string) $mtime : TBTMG_VERSION;
	}

	/**
	 * Data handed to tools.js.
	 *
	 * @param int $game_id Game being edited.
	 * @return array
	 */
	private function tools_data( int $game_id ): array {
		return array(
			'restBase'     => esc_url_raw( rest_url( Games_Controller::REST_NAMESPACE . '/games' ) ),
			'generateUrl'  => esc_url_raw( rest_url( Games_Controller::REST_NAMESPACE . '/generate' ) ),
			'nonce'        => wp_create_nonce( 'wp_rest' ),
			'minPairs'     => Game_Validator::MIN_PAIRS,
			'maxPairs'     => Game_Validator::MAX_PAIRS,
			// The create dialog is built in JS, so it needs the same cap the
			// server-rendered title fields carry.
			'titleMax'     => Game_Validator::TITLE_MAX,
			'canGenerate'  => Access::can_generate(),
			'gameId'       => $game_id,
			'generatorUrl' => esc_url_raw( Tools_Shortcode::generator_url() ),
			'strings'      => array(
				'generating'      => __( 'Generating — this can take up to 30 seconds.', 'tbt-matching-games' ),
				'generated'       => __( 'Game generated. Review the pairs, then save.', 'tbt-matching-games' ),
				'generateFailed'  => __( 'The game could not be generated. Please try again.', 'tbt-matching-games' ),
				'needTopic'       => __( 'Add a topic first.', 'tbt-matching-games' ),
				'needTitle'       => __( 'Give the game a title.', 'tbt-matching-games' ),
				'saving'          => __( 'Saving…', 'tbt-matching-games' ),
				'savedPublished'  => __( 'Published. Share the link or the QR code with your students.', 'tbt-matching-games' ),
				'savedLive'       => __( 'Saved. Students see the changes straight away.', 'tbt-matching-games' ),
				'savedDraft'      => __( 'Draft saved.', 'tbt-matching-games' ),
				// The last stage, "Approve and share" (docs/APPROVE-AND-SHARE-STANDARD.md).
				'stateNew'        => __( 'Not saved yet.', 'tbt-matching-games' ),
				'stateDraft'      => __( 'Draft — students cannot open it yet.', 'tbt-matching-games' ),
				'statePublished'  => __( 'Published — students with the link can play.', 'tbt-matching-games' ),
				'approvePublish'  => __( 'Approve and publish', 'tbt-matching-games' ),
				'saveChanges'     => __( 'Save changes', 'tbt-matching-games' ),
				'confirmUnpublish' => __( 'Move this game back to drafts? Students will no longer be able to open it.', 'tbt-matching-games' ),
				'saveFailed'      => __( 'The game could not be saved.', 'tbt-matching-games' ),
				'loading'         => __( 'Loading…', 'tbt-matching-games' ),
				'empty'           => __( 'You have not built any games yet.', 'tbt-matching-games' ),
				'emptySearch'     => __( 'No games match that search.', 'tbt-matching-games' ),
				'published'       => __( 'Published', 'tbt-matching-games' ),
				'draft'           => __( 'Draft', 'tbt-matching-games' ),
				'open'            => __( 'Open', 'tbt-matching-games' ),
				'openNewTab'      => __( 'Open %s in a new tab', 'tbt-matching-games' ),
				'edit'            => __( 'Edit', 'tbt-matching-games' ),
				'share'           => __( 'Share', 'tbt-matching-games' ),
				'duplicate'       => __( 'Duplicate', 'tbt-matching-games' ),
				'delete'          => __( 'Delete', 'tbt-matching-games' ),
				'confirmDelete'   => __( 'Move this game to the trash?', 'tbt-matching-games' ),
				'deleted'         => __( 'Game moved to the trash.', 'tbt-matching-games' ),
				'duplicated'      => __( 'A draft copy was created.', 'tbt-matching-games' ),
				'createHeading'   => __( 'Create a new game', 'tbt-matching-games' ),
				'titleLabel'      => __( 'Game title', 'tbt-matching-games' ),
				'cancel'          => __( 'Cancel', 'tbt-matching-games' ),
				'create'          => __( 'Create', 'tbt-matching-games' ),
				'creating'        => __( 'Creating…', 'tbt-matching-games' ),
				/* translators: %d: number of characters still allowed in the title. */
				'charsLeft'       => __( '%d characters left', 'tbt-matching-games' ),
				'createFailed'    => __( 'The game could not be created.', 'tbt-matching-games' ),
				/* translators: %s: game title. */
				'confirmDiscard'  => __( 'Discard “%s”? It will be moved to the trash.', 'tbt-matching-games' ),
				'discarding'      => __( 'Discarding…', 'tbt-matching-games' ),
				'copied'          => __( 'Copied!', 'tbt-matching-games' ),
				'studentLink'     => __( 'Student link', 'tbt-matching-games' ),
				'copyLink'        => __( 'Copy link', 'tbt-matching-games' ),
				'linkHint'        => __( 'Anyone with the link can play — no login needed. The link stays the same when you edit the game later.', 'tbt-matching-games' ),
				'qrLabel'         => __( 'QR code for the student link', 'tbt-matching-games' ),
				'lessonLabel'     => __( 'Put it in a lesson', 'tbt-matching-games' ),
				'copyShortcode'   => __( 'Copy shortcode', 'tbt-matching-games' ),
				'shortcodeHint'   => __( 'Paste it into any page or post, such as a lesson in Divi, and the game appears there.', 'tbt-matching-games' ),
				'draftNoShare'    => __( 'This game is a draft, so it has no public link yet. Complete the pairs and save to publish it.', 'tbt-matching-games' ),
				'pairCount'       => __( '%1$d of %2$d–%3$d pairs', 'tbt-matching-games' ),
				'pairsIncomplete' => __( 'Fill in both sides of every pair.', 'tbt-matching-games' ),
				'left'            => __( 'Left', 'tbt-matching-games' ),
				'right'           => __( 'Right', 'tbt-matching-games' ),
				'moveUp'          => __( 'Move up', 'tbt-matching-games' ),
				'moveDown'        => __( 'Move down', 'tbt-matching-games' ),
				'removePair'      => __( 'Remove pair', 'tbt-matching-games' ),
				'pairLabel'       => __( 'Pair %d', 'tbt-matching-games' ),
				// "Import pairs" in the Pairs stage.
				'importNothing'   => __( 'Nothing to import. Put | between the left and right side of each line.', 'tbt-matching-games' ),
				/* translators: %d: maximum number of pairs. */
				'importNoRoom'    => __( 'The game already has %d pairs. Tick “Replace the current pairs” or remove some first.', 'tbt-matching-games' ),
				'importDoneOne'   => __( '1 pair imported.', 'tbt-matching-games' ),
				/* translators: %d: number of pairs imported. */
				'importDone'      => __( '%d pairs imported.', 'tbt-matching-games' ),
				/* translators: 1: pairs left out, 2: maximum number of pairs. */
				'importFull'      => __( '%1$d did not fit — a game holds %2$d pairs at most.', 'tbt-matching-games' ),
				/* translators: %s: comma-separated line numbers. */
				'importSkipped'   => __( 'Skipped line %s: no | or tab, or an empty side.', 'tbt-matching-games' ),
				'modified'        => __( 'Edited %s', 'tbt-matching-games' ),
				'networkError'    => __( 'Something went wrong. Check your connection and try again.', 'tbt-matching-games' ),
				'sessionExpired'  => __( 'Your session has expired. Refresh the page and try again.', 'tbt-matching-games' ),
				'quota'           => __( 'You have used this period\'s generation limit.', 'tbt-matching-games' ),
				'prevPage'        => __( 'Previous', 'tbt-matching-games' ),
				'nextPage'        => __( 'Next', 'tbt-matching-games' ),
				'pageOf'          => __( 'Page %1$d of %2$d', 'tbt-matching-games' ),
				'clearFilters'    => __( 'Clear filters', 'tbt-matching-games' ),
				/* translators: 1: games shown, 2: games in the library, 3: "game" or "games". */
				'filterOf'        => __( '%1$d of %2$d %3$s', 'tbt-matching-games' ),
				'gameOne'         => __( 'game', 'tbt-matching-games' ),
				'gameMany'        => __( 'games', 'tbt-matching-games' ),
			),
		);
	}
}
