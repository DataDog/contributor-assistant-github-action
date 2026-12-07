import {
    CommitterMap
} from '../interfaces'
import * as input from '../shared/getInputs'
import { getPrSignComment } from '../shared/pr-sign-comment'

function signingInstructions(signature: string): string {
    // Keep custom signatures containing Markdown fences inside a single copyable block.
    const backticks = signature.match(/`+/g) || []
    const fence = '`'.repeat(Math.max(3, ...backticks.map(run => run.length + 1)))
    const instructions = input.getCustomSignInstructions() ||
        'After reading the document, copy the text below and post it as a **new comment on this pull request**:'
    return `${instructions}\n\n${fence}\n${signature}\n${fence}\n\n`
}

export function commentContent(signed: boolean, committerMap: CommitterMap): string {
    // using a `string` true or false purposely as github action input cannot have a boolean value
    if (input.getUseDcoFlag() == 'true') {
        return dco(signed, committerMap)
    } else {
        return cla(signed, committerMap)
    }
}

function dco(signed: boolean, committerMap: CommitterMap): string {

    if (signed) {
        const line1 = input.getCustomAllSignedPrComment() || `All contributors have signed the DCO  ✍️ ✅`
        const text = `${line1}<br/><sub>Posted by the ****DCO Assistant Lite bot****.</sub>`
        return text
    }
    let committersCount = 1

    if (committerMap && committerMap.signed && committerMap.notSigned) {
        committersCount = committerMap.signed.length + committerMap.notSigned.length

    }

    let you = committersCount > 1 ? `you all` : `you`
    let lineOne = (input.getCustomNotSignedPrComment() || `Thank you for your contribution! We ask that $you read and sign our [Developer Certificate of Origin](${input.getPathToDocument()}) before we can accept your contribution.`).replace('$you', you)
    let text = `${lineOne}\n\n${signingInstructions(input.getCustomPrSignComment() || "I have read the DCO Document and I hereby sign the DCO")}`

    if (committersCount > 1 && committerMap && committerMap.signed && committerMap.notSigned) {
        text += `**${committerMap.signed.length}** out of **${committerMap.signed.length + committerMap.notSigned.length}** committers have signed the DCO.`
        committerMap.signed.forEach(signedCommitter => { text += `<br/>:white_check_mark: (${signedCommitter.name})[https://github.com/${signedCommitter.name}]` })
        committerMap.notSigned.forEach(unsignedCommitter => {
            text += `<br/>:x: @${unsignedCommitter.name}`
        })
        text += '<br/>'
    }

    if (committerMap && committerMap.unknown && committerMap.unknown.length > 0) {
        let seem = committerMap.unknown.length > 1 ? "seem" : "seems"
        let committerNames = committerMap.unknown.map(committer => committer.name)
        text += `**${committerNames.join(", ")}** ${seem} not to be a GitHub user.`
        text += ' You need a GitHub account to be able to sign the DCO. If you have already a GitHub account, please [add the email address used for this commit to your account](https://help.github.com/articles/why-are-my-commits-linked-to-the-wrong-user/#commits-are-not-linked-to-any-user).<br/>'
    }

    if (input.suggestRecheck() == 'true') {
        text += '<sub>You can retrigger this bot by commenting **recheck** in this Pull Request. </sub>'
    }
    text += '<sub>Posted by the ****DCO Assistant Lite bot****.</sub>'
    return text
}

function cla(signed: boolean, committerMap: CommitterMap): string {

    if (signed) {
        const line1 = input.getCustomAllSignedPrComment() || `All contributors have signed the CLA  ✍️ ✅`
        const text = `${line1}<br/><sub>Posted by the ****CLA Assistant Lite bot****.</sub>`
        return text
    }
    let committersCount = 1

    if (committerMap && committerMap.signed && committerMap.notSigned) {
        committersCount = committerMap.signed.length + committerMap.notSigned.length

    }

    let you = committersCount > 1 ? `you all` : `you`
    let lineOne = (input.getCustomNotSignedPrComment() || `Thank you for your contribution! We ask that $you read and sign our [Contributor License Agreement](${input.getPathToDocument()}) before we can accept your contribution.`).replace('$you', you)
    let text = `${lineOne}\n\n${signingInstructions(getPrSignComment())}`

    if (committersCount > 1 && committerMap && committerMap.signed && committerMap.notSigned) {
        text += `**${committerMap.signed.length}** out of **${committerMap.signed.length + committerMap.notSigned.length}** committers have signed the CLA.`
        committerMap.signed.forEach(signedCommitter => { text += `<br/>:white_check_mark: (${signedCommitter.name})[https://github.com/${signedCommitter.name}]` })
        committerMap.notSigned.forEach(unsignedCommitter => {
            text += `<br/>:x: @${unsignedCommitter.name}`
        })
        text += '<br/>'
    }

    if (committerMap && committerMap.unknown && committerMap.unknown.length > 0) {
        let seem = committerMap.unknown.length > 1 ? "seem" : "seems"
        let committerNames = committerMap.unknown.map(committer => committer.name)
        text += `**${committerNames.join(", ")}** ${seem} not to be a GitHub user.`
        text += ' You need a GitHub account to be able to sign the CLA. If you have already a GitHub account, please [add the email address used for this commit to your account](https://help.github.com/articles/why-are-my-commits-linked-to-the-wrong-user/#commits-are-not-linked-to-any-user).<br/>'
    }

    if (input.suggestRecheck() == 'true') {
        text += '<sub>You can retrigger this bot by commenting **recheck** in this Pull Request. </sub>'
    }
    text += '<sub>Posted by the **CLA Assistant Lite bot**.</sub>'
    return text
}
