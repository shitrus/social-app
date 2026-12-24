import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {Keyboard, View} from 'react-native'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'
import {Trans} from '@lingui/react/macro'

import {
  errorText,
  prepareScorecard,
  refFor,
  type ScorecardAttachment,
  type ScorecardAuth,
  type ScorecardGame,
  type ScorecardSearchResult,
  searchScorecards,
} from '#/lib/scorecard'
import {usePdsClient, useSession} from '#/state/session'
import {atoms as a, useTheme, web} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {type DialogControlProps} from '#/components/Dialog'
import * as TextField from '#/components/forms/TextField'
import {Live_Stroke2_Corner0_Rounded as ScoreIcon} from '#/components/icons/Live'
import {Loader} from '#/components/Loader'
import {getGameNumberLabel} from '#/components/Post/Embed/Scoreboard/gameState'
import {Text} from '#/components/Typography'

type Props = {
  onSelect: (scorecard: ScorecardAttachment) => void
  disabled?: boolean
}

/**
 * Composer toolbar button: search for a game and attach its scorecard, the
 * same card the score bot posts, to the user's own post.
 */
export function SelectScorecardBtn({onSelect, disabled}: Props) {
  const {_} = useLingui()
  const t = useTheme()
  const control = Dialog.useDialogControl()

  const onPress = useCallback(() => {
    Keyboard.dismiss()
    control.open()
  }, [control])

  return (
    <>
      <Button
        testID="openScorecardBtn"
        onPress={onPress}
        label={_(msg`Add a scorecard`)}
        accessibilityHint={_(msg`Opens a search for a game's live scorecard`)}
        style={a.p_sm}
        variant="ghost"
        shape="round"
        color="primary"
        disabled={disabled}>
        <ScoreIcon size="lg" style={disabled && t.atoms.text_contrast_low} />
      </Button>

      <Dialog.Outer control={control} nativeOptions={{fullHeight: true}}>
        <Dialog.Handle />
        <ScorecardSearch control={control} onSelect={onSelect} />
      </Dialog.Outer>
    </>
  )
}

function ScorecardSearch({
  control,
  onSelect,
}: {
  control: DialogControlProps
  onSelect: (scorecard: ScorecardAttachment) => void
}) {
  const {_} = useLingui()
  const t = useTheme()
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<ScorecardSearchResult | null>(null)
  const [searching, setSearching] = useState(false)
  const [preparing, setPreparing] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const pdsClient = usePdsClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const auth = useMemo<ScorecardAuth | undefined>(
    () => (did ? {client: pdsClient, did} : undefined),
    [pdsClient, did],
  )

  // Closing the window cancels what it was still loading
  useEffect(() => () => abort.current?.abort(), [])

  const onSearch = useCallback(async () => {
    const q = query.trim()
    if (!q || searching) return
    abort.current?.abort()
    const ac = new AbortController()
    abort.current = ac
    setSearching(true)
    setPreparing(null)
    setResult(null)
    setError(null)
    try {
      const r = await searchScorecards(q, ac.signal, auth)
      if (!ac.signal.aborted) setResult(r)
    } catch (e) {
      if (!ac.signal.aborted) setError(errorText(e))
    } finally {
      if (!ac.signal.aborted) setSearching(false)
    }
  }, [query, searching, auth])

  const onPick = useCallback(
    async (game: ScorecardGame) => {
      if (preparing) return
      const ac = new AbortController()
      abort.current = ac
      setPreparing(game.key)
      setError(null)
      try {
        const sc = await prepareScorecard(refFor(game), auth, ac.signal)
        if (!ac.signal.aborted) control.close(() => onSelect(sc))
      } catch (e) {
        if (!ac.signal.aborted) setError(errorText(e))
      } finally {
        if (!ac.signal.aborted) setPreparing(null)
      }
    },
    [control, onSelect, preparing, auth],
  )

  return (
    <Dialog.ScrollableInner
      label={_(msg`Add a scorecard`)}
      // The window takes the focus when a focused button in it goes away
      style={web({outline: 'none'})}>
      <View style={[a.gap_md]}>
        <Text style={[a.text_2xl, a.font_semi_bold, a.leading_tight]}>
          <Trans>Add a scorecard</Trans>
        </Text>
        <View style={[a.gap_sm]}>
          <TextField.LabelText>
            <Trans>Team, school, golfer, driver or league</Trans>
          </TextField.LabelText>
          <View style={[a.flex_row, a.gap_sm, a.align_center]}>
            <View style={[a.flex_1]}>
              <TextField.Root>
                <Dialog.Input
                  testID="scorecardSearchInput"
                  label={_(msg`Search for a game`)}
                  placeholder={_(msg`e.g. Bengals, golf`)}
                  value={query}
                  onChangeText={setQuery}
                  autoFocus
                  returnKeyType="search"
                  blurOnSubmit={false}
                  onSubmitEditing={() => void onSearch()}
                />
              </TextField.Root>
            </View>
            <Button
              label={_(msg`Search`)}
              size="large"
              color="primary"
              variant="solid"
              disabled={!query.trim() || searching}
              onPress={() => void onSearch()}>
              <ButtonText>
                <Trans>Search</Trans>
              </ButtonText>
            </Button>
          </View>
        </View>

        {error ? <Admonition type="error">{error}</Admonition> : null}
        {searching ? (
          <View style={[a.align_center, a.py_md]}>
            <Loader size="lg" />
          </View>
        ) : null}

        {result && !searching ? (
          <View style={[a.gap_sm]}>
            {result.note ? (
              <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                {result.note}
              </Text>
            ) : null}
            {result.games.length === 0 ? (
              <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
                <Trans>No games found for “{result.query}”.</Trans>
              </Text>
            ) : (
              result.games.map(g => (
                <Button
                  key={g.key}
                  testID={`scorecardGame-${g.rkey}`}
                  label={[g.title, getGameNumberLabel(g, result.games), g.line]
                    .filter(Boolean)
                    .join('. ')}
                  onPress={() => void onPick(g)}
                  disabled={!!preparing}
                  style={[
                    a.w_full,
                    a.p_md,
                    a.rounded_md,
                    a.border,
                    a.justify_start,
                    g.best
                      ? {borderColor: t.palette.primary_500}
                      : t.atoms.border_contrast_low,
                  ]}>
                  <View
                    style={[a.flex_row, a.align_center, a.gap_md, a.flex_1]}>
                    <View style={[a.flex_1, a.gap_2xs]}>
                      <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
                        {[
                          g.leagueLabel || g.league.toUpperCase(),
                          getGameNumberLabel(g, result.games),
                          g.best && _(msg`Best match`),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                      <Text style={[a.text_md, a.font_semi_bold]}>
                        {g.title}
                      </Text>
                      <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                        {g.line}
                      </Text>
                    </View>
                    {preparing === g.key ? <Loader size="md" /> : null}
                  </View>
                </Button>
              ))
            )}
          </View>
        ) : null}

        <Text style={[a.text_xs, t.atoms.text_contrast_low]}>
          <Trans>
            The card shows the score at the moment you add it, and links to the
            live score.
          </Trans>
        </Text>
      </View>
      <Dialog.Close />
    </Dialog.ScrollableInner>
  )
}
