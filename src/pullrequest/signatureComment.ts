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
    const comment = rawComment.trim().toLowerCase()
    const customSignature = getCustomPrSignComment()
    if (customSignature) {
        const signature = customSignature.toLowerCase()
        // The bare paste keeps the raw comparison (a signature may itself contain
        // Markdown fences); the stripped comparison accepts fenced copies and
        // quote replies of the bot's signing prompt.
        return signature === comment || signature === stripCodeFences(comment)
    }
    // using a `string` true or false purposely as github action input cannot have a boolean value
    // the `m` flag lets the signature line match inside multi-line comments such as
    // fenced copies of the signing block or quote replies to the bot's prompt
    switch (getUseDcoFlag()) {
        case 'true':
            return comment.match(/^.*i \s*have \s*read \s*the \s*dco \s*document \s*and \s*i \s*hereby \s*sign \s*the \s*dco.*$/m) !== null
        case 'false':
            return comment.match(/^.*i \s*have \s*read \s*the \s*cla \s*document \s*and \s*i \s*hereby \s*sign \s*the \s*cla.*$/m) !== null
        default:
            return false
    }
}

// Contributors may copy the fenced signing block including its fence lines, quote
// the bot's prompt in a reply, or paste the whole prompt back. Remove quote markers
// and code fences so the signature itself is what gets compared.
function stripCodeFences(comment: string): string {
    const unquoted = comment.replace(/^>[ \t]?/gm, '')
    // The closing fence must repeat the opening one, so inner fences of the same
    // or shorter length inside the signature do not truncate the block.
    const fenced = unquoted.match(/^\s*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n[ \t]*(\1)[ \t]*$/m)
    return fenced ? fenced[2].trim() : unquoted
}
