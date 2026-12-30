// Compartilhar as memórias entre DUAS contas. Quem criou as memórias gera um código de convite;
// a outra pessoa cria a conta dela e usa o código. Depois disso as duas contas enxergam o mesmo conteúdo.
import { randomInt } from 'node:crypto';
import { currentUser } from './_lib/auth.js';
import { getDb, memories, users } from './_lib/db.js';
import { allow, fail, HttpError, readJson, send } from './_lib/http.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O/1/I, para não confundir ao digitar
const INVITE_MS = 48 * 60 * 60 * 1000;
const MAX_MEMBERS = 2;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

const makeCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const normalize = c => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const invitesCol = async () => (await getDb()).collection('invites');
const membersOf = async spaceId => (await (await users()).find({ $or: [{ _id: spaceId }, { spaceId }] }).toArray());

async function ownMemoryCount(ownId) {
  const doc = await (await memories()).findOne({ _id: ownId });
  return (doc?.data?.memorias ?? []).filter(m => !m.exemplo).length;
}

export default async function handler(req, res) {
  if (!allow(req, res, ['GET', 'POST'])) return;
  try {
    const user = await currentUser(req);
    if (!user) throw new HttpError(401, 'Sua sessão expirou. Entre novamente.');
    const ucol = await users();
    const icol = await invitesCol();
    const isHost = user.ownId === user.id;

    if (req.method === 'GET') {
      const members = await membersOf(user.id);
      const host = members.find(m => m._id === user.id);
      const role = !isHost ? 'partner' : members.length > 1 ? 'host' : 'solo';
      const invite = isHost && members.length < MAX_MEMBERS ? await icol.findOne({ spaceId: user.id, expiresAt: { $gt: new Date() } }) : null;
      return send(res, 200, {
        role,
        hostName: host?.name ?? '',
        members: members.map(m => ({ name: m.name, you: m._id === user.ownId })),
        invite: invite ? { code: invite._id, expiresAt: invite.expiresAt } : null,
        ownMemories: role === 'solo' ? await ownMemoryCount(user.ownId) : 0,
      });
    }

    const body = await readJson(req, 5_000);
    const action = body.action;

    if (action === 'invite') {
      if (!isHost) throw new HttpError(403, 'Só quem criou as memórias pode convidar.');
      if ((await membersOf(user.id)).length >= MAX_MEMBERS) throw new HttpError(409, 'As memórias já são compartilhadas com outra pessoa.');
      await icol.deleteMany({ spaceId: user.id });
      const expiresAt = new Date(Date.now() + INVITE_MS);
      for (let i = 0; ; i++) {
        const code = makeCode();
        try { await icol.insertOne({ _id: code, spaceId: user.id, createdBy: user.ownId, expiresAt }); return send(res, 200, { code, expiresAt }); }
        catch (e) { if (e?.code !== 11000 || i > 5) throw e; }
      }
    }

    if (action === 'join') {
      if (!isHost) throw new HttpError(409, 'Você já está compartilhando as memórias de outra pessoa.');
      const me = await ucol.findOne({ _id: user.ownId });
      if (me?.joinLockedUntil && me.joinLockedUntil > Date.now()) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
      if ((await membersOf(user.ownId)).length > 1) throw new HttpError(409, 'Outra pessoa já usa as suas memórias. Pare de compartilhar antes de entrar nas de outra pessoa.');

      const code = normalize(body.code);
      const invite = code.length === 8 ? await icol.findOne({ _id: code, expiresAt: { $gt: new Date() } }) : null;
      if (!invite || invite.spaceId === user.ownId) {
        const fails = (me?.joinFails ?? 0) + 1;
        await ucol.updateOne({ _id: user.ownId }, { $set: fails >= MAX_FAILS ? { joinFails: 0, joinLockedUntil: Date.now() + LOCK_MS } : { joinFails: fails } });
        throw new HttpError(404, 'Código inválido ou vencido. Peça um novo.');
      }
      if ((await membersOf(invite.spaceId)).length >= MAX_MEMBERS) throw new HttpError(409, 'Estas memórias já estão compartilhadas com outra pessoa.');
      const mine = await ownMemoryCount(user.ownId);
      if (mine > 0 && body.confirm !== true) return send(res, 409, { error: `Esta conta tem ${mine} memória(s) própria(s). Ao entrar, elas deixam de aparecer. Confirme para continuar.`, needsConfirm: true });

      await ucol.updateOne({ _id: user.ownId }, { $set: { spaceId: invite.spaceId, joinFails: 0, joinLockedUntil: 0 } });
      await icol.deleteMany({ spaceId: invite.spaceId });
      return send(res, 200, { ok: true });
    }

    if (action === 'leave') { // a pessoa convidada sai e volta para a conta (vazia) dela
      if (isHost) throw new HttpError(409, 'Você não está nas memórias de outra pessoa.');
      await ucol.updateOne({ _id: user.ownId }, { $unset: { spaceId: '' } });
      return send(res, 200, { ok: true });
    }

    if (action === 'unshare') { // quem criou as memórias desfaz o compartilhamento
      if (!isHost) throw new HttpError(403, 'Só quem criou as memórias pode fazer isso.');
      await ucol.updateMany({ spaceId: user.ownId }, { $unset: { spaceId: '' } });
      await icol.deleteMany({ spaceId: user.ownId });
      return send(res, 200, { ok: true });
    }

    throw new HttpError(400, 'Ação inválida.');
  } catch (e) { fail(res, e); }
}
