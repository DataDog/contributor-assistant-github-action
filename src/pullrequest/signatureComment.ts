import { octokit } from '../octokit'
import { context } from '@actions/github'
import { CommitterMap, CommittersDetails, ReactedCommitterMap } from '../interfaces'
import { getUseDcoFlag, getCustomPrSignComment } from '../shared/getInputs'

import * as core from '@actions/core'

export default async function signatureWithPRComment(committerMap: CommitterMap, committers): Promise<ReactedCommitterMap> {

    let repoId = context.payload.repository!.id
    let prResponse = await octokit.issues.listComments({
        owner: context.repo.owner,
        repo: context.repo.repo,
        issue_number: context.issue.number
    })
    let listOfPRComments = [] as CommittersDetails[]
    let filteredListOfPRComments = [] as CommittersDetails[]

    prResponse?.data.map((prComment) => {
        listOfPRComments.push({
            name: prComment.user.login,
            id: prComment.user.id,
            comment_id: prComment.id,
            body: prComment.body.trim().toLowerCase(),
            created_at: prComment.created_at,
            repoId: repoId,
            pullRequestNo: context.issue.number
        })
    })
    listOfPRComments.map(comment => {
        if (isCommentSignedByUser(comment.body || "", comment.name)) {
            filteredListOfPRComments.push(comment)
        }
    })
    for (var i = 0; i < filteredListOfPRComments.length; i++) {
        delete filteredListOfPRComments[i].body
    }
    /*
    *checking if the reacted committers are not the signed committers(not in the storage file) and filtering only the unsigned committers
    */
    const newSigned = filteredListOfPRComments.filter(commentedCommitter => committerMap.notSigned!.some(notSignedCommitter => commentedCommitter.id === notSignedCommitter.id))

    /*
    * checking if the commented users are only the contributors who has committed in the same PR (This is needed for the PR Comment and changing the status to success when all the contributors has reacted to the PR)
    */
    const onlyCommitters = committers.filter(committer => filteredListOfPRComments.some(commentedCommitter => committer.id == commentedCommitter.id))
    const commentedCommitterMap: ReactedCommitterMap = {
        newSigned,
        onlyCommitters,
        allSignedFlag: false
    }

    return commentedCommitterMap

}

export function isCommentSignedByUser(rawComment: string, commentAuthor: string): boolean {
    if (commentAuthor === 'github-actions[bot]') {
        return false
    }
    const expected = getExpectedSignature()
    if (expected === undefined) {
        return false
    }
    // A comment counts as a signature only when it contains the signature itself and
    // nothing else: pasted bare, wrapped in the code fences of the signing block, or
    // quote-prefixed as a reply to the bot's signing block. Extra prose around it -
    // including the whole bot prompt and dissent on a fence line - is not consent.
    // The raw comparison keeps a custom signature whose own lines begin with quote
    // markers or fence lines working when pasted bare or fence-wrapped; quoted replies
    // of such signatures are ambiguous by nature and stay unsupported.
    // Normalize line endings first: comment bodies may arrive with CRLF breaks,
    // and the fence and quote handling below works on LF lines only.
    const raw = rawComment.replace(/\r\n?/g, '\n').trim().toLowerCase()
    const unquoted = raw.replace(/^>[ \t]?/gm, '')
    return (
        normalize(unwrapFences(raw)) === expected ||
        normalize(unwrapFences(unquoted)) === expected ||
        normalize(raw) === expected
    )
}

// The expected signature text: the custom signature when configured, otherwise
// the default CLA or DCO phrase.
// using a `string` true or false purposely as github action input cannot have a boolean value
function getExpectedSignature(): string | undefined {
    const customSignature = getCustomPrSignComment()
    if (customSignature) {
        return normalize(customSignature)
    }
    switch (getUseDcoFlag()) {
        case 'true':
            return normalize('i have read the dco document and i hereby sign the dco')
        case 'false':
            return normalize('i have read the cla document and i hereby sign the cla')
        default:
            return undefined
    }
}

// Collapse insignificant whitespace (between words and around the text) and drop
// one trailing period, as a contributor hand-typing the phrase might add.
function normalize(text: string): string {
    return text.toLowerCase().replace(/\s+/g, ' ').trim().replace(/\.$/, '')
}

// When the whole comment is one fenced block, its content is the signature. The
// opening fence must be bare (fence characters only, as the prompt renders), so
// text on the fence line cannot smuggle in dissent; the closing fence repeats the
// opening one, which pairs with the fence-lengthening logic in the prompt: inner
// fences inside the signature do not truncate the block.
function unwrapFences(text: string): string {
    const fenced = text.match(/^\s*(`{3,}|~{3,})[ \t]*\n([\s\S]*?)\n[ \t]*(\1)[ \t]*$/)
    return fenced ? fenced[2] : text
}
