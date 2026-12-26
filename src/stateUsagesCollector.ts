// Executed by js-controller via IPC when this adapter instance is stopped.
// No HomeKit initialization, credentials, direct database connection or state writes.
import { collectStateUsages, StateUsagesAnswer, StateUsagesRequest } from './shared/stateUsages';

if (process.send) {
    let lastId = 0;
    function call(method: string, ...args: unknown[]): Promise<any> {
        return new Promise((resolve, reject) => {
            const id = ++lastId;
            const onReply = (message: any) => {
                if (message?.type !== 'reply' || message.id !== id) return;
                process.removeListener('message', onReply);
                if (message.error) reject(new Error('Controller could not read Yahka configuration'));
                else resolve(message.result);
            };
            process.on('message', onReply);
            process.send({ type: 'call', id, method, args });
        });
    }

    async function collect(): Promise<StateUsagesAnswer> {
        const request: StateUsagesRequest & { instance: string } = await call('getRequest');
        if (typeof request?.instance !== 'string' || !/^yahka\.\d+$/.test(request.instance)) {
            return { version: 1, usages: [], error: 'Invalid Yahka instance' };
        }
        const object = await call('getObject', `system.adapter.${request.instance}`);
        return collectStateUsages(request.instance, object?.native, request);
    }

    function respond(result: StateUsagesAnswer): void {
        process.send({ type: 'result', result });
    }

    collect().then(respond, () => respond({ version: 1, usages: [], error: 'Could not read Yahka configuration' }));
}
