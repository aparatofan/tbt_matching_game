<?php
/**
 * Matching game shortcode.
 *
 * @package TBT_Matching_Games
 */

namespace TBT\MatchingGames;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Shortcode {
	private Renderer $renderer;

	public function __construct( Renderer $renderer ) {
		$this->renderer = $renderer;
	}

	/**
	 * Register shortcode.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_shortcode( 'tbt_matching_game', array( $this, 'render' ) );
	}

	/**
	 * Render shortcode output.
	 *
	 * An embedded game shows the light lesson headline by default (0.13.0):
	 * light blue card, violet edge, level · label · pairs, title and
	 * instructions — the same look as TBT Paraphrase in a lesson. The big
	 * blue hero repeated the lesson's own header, so it stays opt-in:
	 * header="yes" brings it back (show_title / show_instructions then work
	 * as before), header="no" shows no headline at all. The standalone game
	 * page does not go through here and keeps its hero.
	 *
	 * @param array|string $atts Shortcode attributes.
	 * @return string
	 */
	public function render( $atts ): string {
		$atts = shortcode_atts(
			array(
				'id'                => 0,
				'header'            => '',
				'show_title'        => 'yes',
				'show_instructions' => 'yes',
				'compact'           => 'no',
			),
			is_array( $atts ) ? $atts : array(),
			'tbt_matching_game'
		);

		$post_id = absint( $atts['id'] );
		if ( ! $post_id ) {
			return '';
		}

		$mode   = strtolower( trim( (string) $atts['header'] ) );
		$header = 'yes' === $mode;

		return $this->renderer->render(
			$post_id,
			array(
				'show_title'        => $header && 'no' !== strtolower( (string) $atts['show_title'] ),
				'show_instructions' => $header && 'no' !== strtolower( (string) $atts['show_instructions'] ),
				'compact'           => 'yes' === strtolower( (string) $atts['compact'] ),
				'headline'          => ! $header && 'no' !== $mode,
			)
		);
	}
}
