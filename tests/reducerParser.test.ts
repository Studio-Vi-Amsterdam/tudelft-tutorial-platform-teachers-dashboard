import { beforeEach, describe, expect, it, vi } from 'vitest'
import { articlesAPI, chaptersAPI, taxonomiesAPI } from '@/lib/api'
import { reducerParser } from '@/lib/reducerParser'

vi.mock('@/lib/api', () => ({
  articlesAPI: { getAllArticles: vi.fn(), getInfo: vi.fn() },
  chaptersAPI: { getSingleChapter: vi.fn() },
  taxonomiesAPI: { getSoftwareVersions: vi.fn() },
}))

const tutorialInfo = {
  data: {
    courses: [{ id: 10, title: 'Bridges' }],
    softwares: [{ id: 20, title: 'Rhino', version: [{ id: 30, title: '8' }] }],
    subjects: { a: { term_id: 40, name: 'Modelling' } },
    secondary_subjects: [{ id: 41, title: 'Rendering' }],
    keywords: [],
    faculties: [],
    teachers: [],
  },
}

const subjectInfo = {
  categories: [{ id: 1, title: 'Design' }],
  secondary_categories: [{ id: 2, title: 'Analysis' }],
}

beforeEach(() => {
  vi.mocked(articlesAPI.getAllArticles).mockResolvedValue({
    data: [{ id: 7, title: 'Other tutorial' }],
  } as any)
  vi.mocked(taxonomiesAPI.getSoftwareVersions).mockResolvedValue({
    data: [{ term_id: 30, name: '8' }],
  } as any)
})

// Load an article as the API returns it, then build the request that saves it again
const loadAndSave = async (response: object, type: any, info: object) => {
  vi.mocked(articlesAPI.getInfo).mockResolvedValue({ data: info } as any)
  const state = await reducerParser.parseToReducer(response as any, type)
  const request: any = await reducerParser.parseFromReducer(state, 'draft', '99', type)
  return { state, request }
}

const answers = Object.fromEntries(
  [0, 1, 2, 3].flatMap((i) => [
    [`answers_${i}_answer`, `Answer ${i}`],
    [`answers_${i}_is_correct`, i === 2 ? '1' : '0'],
  ]),
)
const imageData = { image: 5, image_url: 'https://a.nl/x.png', has_image_zoom: true }
const videoData = { video: 6, video_url: 'https://a.nl/x.mp4', thumbnail: 8, subtitles: 9 }
const beside = { content: '<p>Text</p>', title: 'Title', hide_title: true }

describe('content blocks survive loading and saving', () => {
  it.each<[string, object]>([
    ['tu-delft-text', { content: '<p>Hi</p>' }],
    ['tu-delft-text', { content: '<p>Hi</p>', title: 'With title' }],
    ['tu-delft-info-box', { title: 'Note', content: '<p>Info</p>' }],
    ['tu-delft-quiz', { title: 'Quiz', question: 'Which?', ...answers, answers: 4 }],
    ['tu-delft-h5p', { title: 'H5P', source: '<iframe></iframe>' }],
    ['tu-delft-image', { title: 'Image', ...imageData }],
    ['tu-delft-video', { title: 'Video', ...videoData }],
    ['tu-delft-image-text', { ...imageData, ...beside }],
    ['tu-delft-text-image', { ...imageData, ...beside }],
    ['tu-delft-video-text', { ...videoData, ...beside }],
    ['tu-delft-text-video', { ...videoData, ...beside }],
    [
      'tu-delft-video-url',
      { subtitle: 'Sub', title: 'T', url: 'https://youtu.be/x', thumbnail: 8 },
    ],
    [
      'tu-delft-download',
      { subtitle: 'Sub', file: 3, file_url: 'https://a.nl/x.pdf', title: 'T', description: 'D' },
    ],
    [
      'tu-delft-content-card',
      {
        title: 'Cards',
        content_card_row: 2,
        content_card_row_0_card_link: 7,
        content_card_row_0_card_title: 'Other tutorial',
        content_card_row_0_card_is_custom_link: false,
        content_card_row_1_card_custom_link: 'https://a.nl',
        content_card_row_1_card_title: 'Site',
        content_card_row_1_card_is_custom_link: true,
      },
    ],
  ])('%s', async (block_name, block_data) => {
    const block = { block_name, block_data }
    const { request } = await loadAndSave({ title: 'A', content: [block] }, 'subjects', subjectInfo)
    expect(request.content).toEqual([block])
  })

  it('skips blocks it does not know', async () => {
    const content = [{ block_name: 'something-else', block_data: {} }]
    const { state } = await loadAndSave({ content }, 'subjects', subjectInfo)
    expect(state.tutorialTop.elements).toEqual([])
  })
})

describe('chapters', () => {
  const load = (content: object[] | null) => {
    vi.mocked(chaptersAPI.getSingleChapter).mockResolvedValue({
      data: { data: { id: 50, title: 'Chapter', content } },
    } as any)
    return loadAndSave({ chapters: [{ id: 50 }] }, 'subjects', subjectInfo)
  }

  it.each([
    ['tu-delft-text', '1 column'],
    ['tu-delft-image-text', 'image left'],
    ['tu-delft-text-image', 'image right'],
    ['tu-delft-video-text', 'video left'],
    ['tu-delft-text-video', 'video right'],
  ])(
    'a first block of %s gives layout "%s", and is saved as the same block',
    async (block_name, layout) => {
      const first = {
        block_name,
        block_data: { content: '<p>Body</p>', ...imageData, ...videoData },
      }
      const second = { block_name: 'tu-delft-text', block_data: { content: '<p>More</p>' } }
      const { state, request } = await load([first, second])
      expect(state.chapters[0].layout).toBe(layout)
      expect(request.chapters[0]).toMatchObject({ id: 50, title: 'Chapter' })
      expect(request.chapters[0].content[0].block_name).toBe(block_name)
      expect(request.chapters[0].content[0].block_data.content).toBe('<p>Body</p>')
      expect(request.chapters[0].content.slice(1)).toEqual([second])
    },
  )

  it('loads a chapter without content as an empty one', async () => {
    const { state } = await load(null)
    expect(state.chapters[0]).toMatchObject({ id: 50, layout: '1 column', elements: [] })
  })
})

describe('article fields', () => {
  it('keeps the tutorial metadata', async () => {
    const fields = {
      title: 'Tutorial',
      description: 'Intro',
      useful_links: '<a>Link</a>',
      useful_links_title: 'More',
      course: 10,
      primary_software: 20,
      software_version: [30],
      primary_subject: 40,
      secondary_subject: 41,
      level: 'Beginner',
      faculty: 'Architecture',
      keywords: ['a'],
      teachers: ['b'],
      mediaIds: [1, 2],
    }
    const { request } = await loadAndSave(fields, 'tutorials', tutorialInfo)
    expect(request).toMatchObject({ ...fields, id: 99, status: 'draft' })
  })

  it.each([[null], [false], [[]]])(
    'saves a tutorial whose software version is %j',
    async (version) => {
      const { state, request } = await loadAndSave(
        { software_version: version },
        'tutorials',
        tutorialInfo,
      )
      expect((state.meta as any).tutorialBelongs.version.value).toEqual({
        id: undefined,
        title: '',
      })
      expect(request.software_version).toEqual([undefined])
    },
  )

  it('keeps the software version when the list of versions could not be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.mocked(taxonomiesAPI.getSoftwareVersions).mockRejectedValue(new Error('offline'))
    const { request } = await loadAndSave({ software_version: [30] }, 'tutorials', tutorialInfo)
    expect(request.software_version).toEqual([30])
  })

  it('keeps the subject categories', async () => {
    const { request } = await loadAndSave(
      { title: 'S', category: '1', secondary_category: '2' },
      'subjects',
      subjectInfo,
    )
    expect(request).toMatchObject({ category: 1, secondary_category: 2 })
  })

  it('falls back to a default title for the useful links', async () => {
    const { request } = await loadAndSave({ title: 'S' }, 'subjects', subjectInfo)
    expect(request.useful_links_title).toBe('Useful links')
  })

  it('still loads the article when the list of tutorials is missing', async () => {
    vi.mocked(articlesAPI.getAllArticles).mockRejectedValue({ response: { status: 404 } })
    const { state } = await loadAndSave({ title: 'S' }, 'subjects', subjectInfo)
    expect(state.tutorialTop.title.text).toBe('S')
  })
})

describe('featured image', () => {
  const lists = {
    keywords: [],
    teachers: [],
    faculty: [],
    software_versions: [],
  }

  describe.each<[string, string, object]>([
    ['tutorials', 'tutorialBelongs', tutorialInfo],
    ['courses', 'courseBelongs', lists],
    ['softwares', 'softwareBelongs', lists],
  ])('%s', (type, section, info) => {
    const image = { id: 77, url: 'https://a.nl/x.png' }
    const load = (featured_image: unknown) =>
      loadAndSave({ software_version: [30], featured_image }, type, info)

    it('is kept when the article is saved again', async () => {
      const { state, request } = await load(image)
      expect((state.meta as any)[section].image.value).toMatchObject({ ...image, format: 'png' })
      expect(request.featured_image).toBe(77)
    })

    it('is cleared after it was removed in the editor', async () => {
      const { state } = await load(image)
      ;(state.meta as any)[section].image.value = { link: '', url: '', type: 'image' }
      const request: any = await reducerParser.parseFromReducer(state, 'draft', '99', type as any)
      expect(request.featured_image).toBe('')
    })

    it('is left alone when only its url is known', async () => {
      const { request } = await load(image.url)
      expect(request.featured_image).toBeNull()
    })

    it('stays empty when the article has none', async () => {
      const { state, request } = await load(false)
      expect((state.meta as any)[section].image.value.url).toBe('')
      expect(request.featured_image).toBe('')
    })
  })
})
