import { describe, expect, it, vi } from 'vitest'
import { validateArticle } from '@/lib/validation'
import {
  setMetafieldsValidationErrors,
  setTutorialDescriptionValid,
  setTutorialTitleValid,
  setValidatedChapters,
  setValidatedTutorialTopElements,
} from '@/redux/features/editorSlice'

const text = (value: string) => ({ text: value, isValid: true })

const validMeta = {
  tutorialBelongs: {
    primary: { required: true, value: { id: 1, title: 'Rhino' } },
    keywords: { required: true, list: ['bridges'], value: '' },
    level: { required: false, value: '' },
  },
  tutorialResponsible: { teachers: { required: false, list: [], value: '' } },
}

const chapter = (overrides = {}) => ({
  layout: '1 column',
  title: text('Chapter'),
  text: text('Body'),
  elements: [],
  subchapters: [],
  ...overrides,
})

const editor = ({
  title = 'Title',
  description = 'Intro',
  elements = [],
  chapters = [],
  meta = validMeta,
}: any = {}) => ({
  tutorialTop: { title: text(title), description: text(description), elements },
  chapters,
  meta,
})

const validate = (state: any, type: any = 'tutorials') => {
  const dispatch = vi.fn()
  const alert = vi.fn()
  const valid = validateArticle(state, type, dispatch, alert)
  const payload = (creator: { type: string }) =>
    dispatch.mock.calls.map(([action]) => action).find((action) => action.type === creator.type)
      ?.payload
  return { valid, alert, payload }
}

describe('validateArticle', () => {
  it('accepts a complete tutorial without alerting', () => {
    const { valid, alert } = validate(editor({ chapters: [chapter()] }))
    expect(valid).toBe(true)
    expect(alert).not.toHaveBeenCalled()
  })

  it.each([
    ['title', setTutorialTitleValid],
    ['description', setTutorialDescriptionValid],
  ])('rejects a blank %s', (field, action) => {
    const { valid, alert, payload } = validate(editor({ [field]: '   ' }))
    expect(valid).toBe(false)
    expect(alert).toHaveBeenCalledTimes(1)
    expect(payload(action)).toBe(false)
  })
})

describe('metafields', () => {
  it('reports each required field that is empty, per section', () => {
    const { valid, payload } = validate(
      editor({
        meta: {
          tutorialBelongs: {
            primary: { required: true, value: { id: undefined, title: '' } },
            keywords: { required: true, list: [], value: '' },
            level: { required: false, value: '' },
          },
          tutorialResponsible: { faculty: { required: true, value: ' ' } },
        },
      }),
    )
    expect(valid).toBe(false)
    expect(payload(setMetafieldsValidationErrors)).toEqual({
      tutorialBelongs: ['primary', 'keywords'],
      tutorialResponsible: ['faculty'],
    })
  })

  it.each([
    ['courses', 'courseBelongs'],
    ['softwares', 'softwareBelongs'],
    ['subjects', 'subjectsInvolve'],
  ])('checks the %s sections', (type, section) => {
    const meta = (value: string) => ({ [section]: { name: { required: true, value } } })
    expect(validate(editor({ meta: meta('x') }), type).valid).toBe(true)
    const { valid, payload } = validate(editor({ meta: meta('') }), type)
    expect(valid).toBe(false)
    expect(payload(setMetafieldsValidationErrors)).toEqual({ [section]: ['name'] })
  })
})

describe('elements', () => {
  const card = (value: object) => ({ tutorialCards: { items: [{ value }] } })
  const file = (overrides = {}) => ({
    file: { file: { id: 1 }, title: text('T'), description: text('D'), ...overrides },
  })
  const externalVideo = (url: string) => ({ externalVideo: { title: text('T'), url: text(url) } })
  const quiz = (answer: string) => ({
    quiz: { question: text('Q'), answers: [{ answer, isCorrect: '1' }] },
  })

  it.each<[string, object, boolean]>([
    ['text may be empty', { text: text('') }, true],
    ['infobox with text', { infobox: { text: text('Note') } }, true],
    ['infobox without text', { infobox: { text: text('') } }, false],
    ['infobox with a blank title', { infobox: { title: text(' '), text: text('Note') } }, false],
    ['h5p without source', { h5pElement: { text: '' } }, false],
    ['image that is chosen', { image: { id: 5 } }, true],
    ['image that is not chosen', { image: {} }, false],
    ['video that is not chosen', { video: {} }, false],
    ['complete file', file(), true],
    ['file without upload', file({ file: undefined }), false],
    ['file without description', file({ description: text('') }), false],
    ['quiz with an answer', quiz('42'), true],
    ['quiz with a blank answer', quiz(' '), false],
    ['card linking to a tutorial', card({ id: 3, title: 'Other' }), true],
    ['card with a custom link', card({ url: 'https://a.nl', title: 'Site' }), true],
    ['card with a custom link but no title', card({ url: 'https://a.nl', title: '' }), false],
    ['external video with a url', externalVideo('https://www.youtube.com/watch?v=abc'), true],
    ['external video with a bad url', externalVideo('not a url'), false],
    ['text layout without text', { textLayout: { text: text('') } }, false],
    [
      'image next to text, not chosen',
      { imageText: { title: text(''), text: text(''), image: {} } },
      false,
    ],
    [
      'video next to text, chosen',
      { textVideo: { title: text(''), text: text(''), video: { id: 2 } } },
      true,
    ],
  ])('%s', (_name, element, expected) => {
    expect(validate(editor({ elements: [element] })).valid).toBe(expected)
    // The same rules apply inside a chapter
    expect(validate(editor({ chapters: [chapter({ elements: [element] })] })).valid).toBe(expected)
  })

  it('marks the exact field that is wrong', () => {
    const { payload } = validate(editor({ elements: [file({ title: text('') })] }))
    expect(payload(setValidatedTutorialTopElements)[0].file).toMatchObject({
      file: { isValid: true },
      title: { isValid: false },
      description: { isValid: true },
    })
  })

  it('marks a blank subtitle of an external video, not its title', () => {
    const element = externalVideo('https://a.nl')
    const { valid, payload } = validate(
      editor({
        elements: [{ externalVideo: { ...element.externalVideo, subchapterTitle: text(' ') } }],
      }),
    )
    expect(valid).toBe(false)
    expect(payload(setValidatedTutorialTopElements)[0].externalVideo).toMatchObject({
      subchapterTitle: { isValid: false },
      title: { isValid: true },
    })
  })
})

describe('chapters', () => {
  it('requires a title and marks only the chapter without one', () => {
    const { valid, payload } = validate(
      editor({ chapters: [chapter(), chapter({ title: text(' ') })] }),
    )
    expect(valid).toBe(false)
    expect(payload(setValidatedChapters).map((c: any) => c.title.isValid)).toEqual([true, false])
  })

  it.each(['image', 'video'])('requires the %s of a chapter to be chosen', (media) => {
    expect(validate(editor({ chapters: [chapter({ [media]: { id: 1 } })] })).valid).toBe(true)
    expect(validate(editor({ chapters: [chapter({ [media]: {} })] })).valid).toBe(false)
  })
})
