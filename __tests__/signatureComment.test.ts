import { CommitterMap } from '../src/interfaces'
import { commentContent } from '../src/pullrequest/pullRequestCommentContent'
import { isCommentSignedByUser } from '../src/pullrequest/signatureComment'
import * as input from '../src/shared/getInputs'

jest.mock('../src/shared/getInputs')
const mockedInput = jest.mocked(input)

// Factory mock (not automock): loading the real src/octokit module requires a
// GITHUB_TOKEN at import time; the matcher under test never touches it.
jest.mock('../src/octokit', () => ({ octokit: {} }))

const committers: CommitterMap = {
  signed: [],
  notSigned: [{ name: 'contributor', id: 1 }],
  unknown: []
}

function copyableSignature(comment: string): string | undefined {
  return comment.match(/^(`{3,})\n([\s\S]*?)\n\1$/m)?.[2]
}

const fence = '```'

function fencedCopy(signature: string): string {
  return `${fence}\n${signature}\n${fence}`
}

function quoteReply(prompt: string): string {
  return prompt
    .split('\n')
    .map(line => `> ${line}`)
    .join('\n')
}

describe.each([
  ['CLA', 'false'],
  ['DCO', 'true']
])('%s signature detection', (document, useDco) => {
  beforeEach(() => {
    jest.resetAllMocks()
    mockedInput.getUseDcoFlag.mockReturnValue(useDco)
    mockedInput.getPathToDocument.mockReturnValue(
      'https://example.com/agreement'
    )
  })

  test('accepts the signature copied out of the rendered prompt', () => {
    const prompt = commentContent(false, committers)
    const signature = copyableSignature(prompt)

    expect(signature).toBe(
      `I have read the ${document} Document and I hereby sign the ${document}`
    )
    expect(isCommentSignedByUser(signature!, 'contributor')).toBe(true)
  })

  test('accepts the signing block copied with its fences', () => {
    const signature = copyableSignature(commentContent(false, committers))!

    expect(isCommentSignedByUser(fencedCopy(signature), 'contributor')).toBe(
      true
    )
  })

  test('accepts the signing block copied with tilde fences', () => {
    const signature = copyableSignature(commentContent(false, committers))!

    expect(
      isCommentSignedByUser(`~~~\n${signature}\n~~~`, 'contributor')
    ).toBe(true)
  })

  test('accepts a quote reply to the signing block', () => {
    const signature = copyableSignature(commentContent(false, committers))!

    expect(
      isCommentSignedByUser(quoteReply(fencedCopy(signature)), 'contributor')
    ).toBe(true)
  })

  test('accepts irregular whitespace between the signature words', () => {
    const spaced =
      `i  have read  the ${document} document and i hereby sign the ${document}`

    expect(isCommentSignedByUser(spaced, 'contributor')).toBe(true)
  })

  test('rejects the whole bot prompt pasted back as the comment', () => {
    const prompt = commentContent(false, committers)

    expect(isCommentSignedByUser(prompt, 'contributor')).toBe(false)
  })

  test('rejects the signature followed by dissenting prose', () => {
    const signature = copyableSignature(commentContent(false, committers))!

    expect(
      isCommentSignedByUser(`${signature}\n\nActually, I don't agree.`, 'contributor')
    ).toBe(false)
  })

  test('rejects the signature embedded in a longer comment', () => {
    const signature = copyableSignature(commentContent(false, committers))!

    expect(
      isCommentSignedByUser(
        `Some context first.\n${signature}\nAnd some closing remarks.`,
        'contributor'
      )
    ).toBe(false)
  })

  test('accepts a hand-typed signature with a trailing period', () => {
    const signature =
      `I have read the ${document} Document and I hereby sign the ${document}.`

    expect(isCommentSignedByUser(signature, 'contributor')).toBe(true)
  })

  test('rejects dissent on the fence line of a fenced copy', () => {
    const signature = copyableSignature(commentContent(false, committers))!

    expect(
      isCommentSignedByUser(
        '``` I object to this agreement\n' + signature + '\n```',
        'contributor'
      )
    ).toBe(false)
    expect(
      isCommentSignedByUser(
        '```objecting\n' + signature + '\n```',
        'contributor'
      )
    ).toBe(false)
  })

  test('accepts fence-wrapped and quoted copies with CRLF line endings', () => {
    const signature = copyableSignature(commentContent(false, committers))!
    const crlf = (text: string) => text.replace(/\n/g, '\r\n')

    expect(
      isCommentSignedByUser(crlf(fencedCopy(signature)), 'contributor')
    ).toBe(true)
    expect(
      isCommentSignedByUser(crlf(quoteReply(fencedCopy(signature))), 'contributor')
    ).toBe(true)
  })

  test('rejects empty and whitespace-only comments', () => {
    expect(isCommentSignedByUser('  \n\t ', 'contributor')).toBe(false)
  })

  test('rejects comments without the signature phrase', () => {
    expect(isCommentSignedByUser('LGTM!', 'contributor')).toBe(false)
  })
})

describe('custom signature detection', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    mockedInput.getUseDcoFlag.mockReturnValue('false')
    mockedInput.getPathToDocument.mockReturnValue(
      'https://example.com/agreement'
    )
  })

  test('accepts a fence-wrapped copy of the custom signing block', () => {
    mockedInput.getCustomPrSignComment.mockReturnValue(
      'I accept the terms of this agreement'
    )
    const signature = copyableSignature(commentContent(false, committers))!

    expect(signature).toBe('I accept the terms of this agreement')
    expect(isCommentSignedByUser(fencedCopy(signature), 'contributor')).toBe(
      true
    )
  })

  test('accepts a fence-containing custom signature pasted bare', () => {
    const signature =
      'I agree to the `terms`.\n\n```text\nThese are my terms.\n```'
    mockedInput.getCustomPrSignComment.mockReturnValue(signature)

    expect(copyableSignature(commentContent(false, committers))).toBe(
      signature
    )
    expect(isCommentSignedByUser(signature, 'contributor')).toBe(true)
  })

  test('accepts a fenced copy of a fence-containing custom signature', () => {
    const signature =
      'I agree to the `terms`.\n\n```text\nThese are my terms.\n```'
    mockedInput.getCustomPrSignComment.mockReturnValue(signature)
    const blockFence = '`'.repeat(4)

    expect(
      isCommentSignedByUser(
        `${blockFence}\n${signature}\n${blockFence}`,
        'contributor'
      )
    ).toBe(true)
  })

  test('accepts a quote reply with bare > separators around a multi-line custom signature', () => {
    const signature = 'I accept the terms.\n\nI have read the document.'
    mockedInput.getCustomPrSignComment.mockReturnValue(signature)
    const quoted = signature
      .split('\n')
      .map(line => (line === '' ? '>' : `> ${line}`))
      .join('\n')

    expect(isCommentSignedByUser(quoted, 'contributor')).toBe(true)
  })

  test('accepts a quote reply to a custom signing block', () => {
    mockedInput.getCustomPrSignComment.mockReturnValue(
      'I accept the terms of this agreement'
    )
    const signature = copyableSignature(commentContent(false, committers))!

    expect(
      isCommentSignedByUser(quoteReply(fencedCopy(signature)), 'contributor')
    ).toBe(true)
  })

  test('accepts a custom signature that begins with a fence line pasted bare', () => {
    const signature = '```text\nI accept the terms.\n```'
    mockedInput.getCustomPrSignComment.mockReturnValue(signature)

    expect(copyableSignature(commentContent(false, committers))).toBe(
      signature
    )
    expect(isCommentSignedByUser(signature, 'contributor')).toBe(true)
  })

  test('accepts a custom signature with line-leading quote markers pasted bare and fenced', () => {
    const signature = 'I accept the terms:\n> all of them\nDone.'
    mockedInput.getCustomPrSignComment.mockReturnValue(signature)

    expect(isCommentSignedByUser(signature, 'contributor')).toBe(true)
    expect(isCommentSignedByUser(fencedCopy(signature), 'contributor')).toBe(
      true
    )
  })

  test('rejects the whole custom prompt pasted back as the comment', () => {
    mockedInput.getCustomPrSignComment.mockReturnValue(
      'I accept the terms of this agreement'
    )

    expect(isCommentSignedByUser(commentContent(false, committers), 'contributor')).toBe(false)
  })

  test('rejects the default phrase when a custom signature is configured', () => {
    mockedInput.getCustomPrSignComment.mockReturnValue(
      'I accept the terms of this agreement'
    )

    expect(
      isCommentSignedByUser(
        'I have read the CLA Document and I hereby sign the CLA',
        'contributor'
      )
    ).toBe(false)
  })

  test('ignores the bot as a comment author', () => {
    expect(
      isCommentSignedByUser(
        'I have read the CLA Document and I hereby sign the CLA',
        'github-actions[bot]'
      )
    ).toBe(false)
  })
})
