import { CommitterMap } from '../src/interfaces'
import { commentContent } from '../src/pullrequest/pullRequestCommentContent'
import * as input from '../src/shared/getInputs'

jest.mock('../src/shared/getInputs')
const mockedInput = jest.mocked(input)

const committers: CommitterMap = {
  signed: [],
  notSigned: [{ name: 'contributor', id: 1 }],
  unknown: []
}

function copyableSignature(comment: string): string | undefined {
  return comment.match(/^(`{3,})\n([\s\S]*?)\n\1$/m)?.[2]
}

describe.each([
  ['CLA', 'false', 'Contributor License Agreement'],
  ['DCO', 'true', 'Developer Certificate of Origin']
])('%s signing instructions', (document, useDco, documentName) => {
  beforeEach(() => {
    jest.resetAllMocks()
    mockedInput.getUseDcoFlag.mockReturnValue(useDco)
    mockedInput.getPathToDocument.mockReturnValue(
      'https://example.com/agreement'
    )
  })

  test('explains where to post and provides only the signature in a copyable block', () => {
    const comment = commentContent(false, committers)

    expect(comment).toContain(
      `[${documentName}](https://example.com/agreement)`
    )
    expect(comment).toContain('After reading the document, copy the text below')
    expect(comment).toContain(
      'post it as a **new comment on this pull request**'
    )
    expect(copyableSignature(comment)).toBe(
      `I have read the ${document} Document and I hereby sign the ${document}`
    )
  })

  test('keeps custom introductory and signing text, including Markdown fences', () => {
    const signature =
      'I agree to the `terms`.\n\n```text\nThese are my terms.\n```'
    mockedInput.getCustomNotSignedPrComment.mockReturnValue(
      'Welcome, $you! Please read our agreement.'
    )
    mockedInput.getCustomPrSignComment.mockReturnValue(signature)

    const comment = commentContent(false, committers)

    expect(comment).toContain('Welcome, you! Please read our agreement.')
    expect(comment).toContain(
      'post it as a **new comment on this pull request**'
    )
    expect(copyableSignature(comment)).toBe(signature)
  })

  test('uses custom signing instructions when provided', () => {
    mockedInput.getCustomSignInstructions.mockReturnValue(
      'Copy the text below and send it as a new comment.'
    )

    const comment = commentContent(false, committers)

    expect(comment).toContain(
      'Copy the text below and send it as a new comment.'
    )
    expect(comment).not.toContain('After reading the document')
    expect(copyableSignature(comment)).toBe(
      `I have read the ${document} Document and I hereby sign the ${document}`
    )
  })

  test('keeps contributor status and recheck instructions outside the signature block', () => {
    mockedInput.suggestRecheck.mockReturnValue('true')
    const comment = commentContent(false, {
      signed: [{ name: 'signed-contributor', id: 2 }],
      notSigned: committers.notSigned,
      unknown: [{ name: 'unknown-contributor', id: 3 }]
    })

    expect(copyableSignature(comment)).toBe(
      `I have read the ${document} Document and I hereby sign the ${document}`
    )
    expect(comment).toContain(
      `**1** out of **2** committers have signed the ${document}.`
    )
    expect(comment).toContain(':x: @contributor')
    expect(comment).toContain(
      '**unknown-contributor** seems not to be a GitHub user.'
    )
    expect(comment).toContain('commenting **recheck**')
  })

  test('does not ask contributors to sign again once everyone has signed', () => {
    const comment = commentContent(true, committers)

    expect(comment).toContain(`All contributors have signed the ${document}`)
    expect(copyableSignature(comment)).toBeUndefined()
    expect(comment).not.toContain('new comment')

    mockedInput.getCustomAllSignedPrComment.mockReturnValue(
      'Everyone has signed. Thank you!'
    )
    expect(commentContent(true, committers)).toContain(
      'Everyone has signed. Thank you!'
    )
  })
})
