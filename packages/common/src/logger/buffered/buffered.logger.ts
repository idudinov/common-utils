import { clamp } from '../../math/calc.js';
import { type ILogger, LogLevels, type LogLevelTypes, type LogLevelValues } from '../types.js';
import { BaseBufferedLogger, type LogEntry } from './base.js';

const Prefixes: Record<LogLevelValues, string> = {
    [1]: '\n\t--->',
    [2]: '\n\t---> [WARN]',
    [3]: '\n\t---> [ERROR]',
};

const Methods: Record<number, LogLevelTypes> = {
    [LogLevels.log]: 'log',
    [LogLevels.warn]: 'warn',
    [LogLevels.error]: 'error',
};

export class BufferedLogger extends BaseBufferedLogger {

    private readonly _target: ILogger;

    constructor(name: string, target: ILogger) {
        super(name);
        this._target = target;
    }

    protected doFlush(buffer: LogEntry[]) {
        const result: any[] = [
            this.name,
        ];
        let maxLevel: number = LogLevels.log;

        for (const [level, args] of buffer) {
            if (level > maxLevel) {
                maxLevel = level;
            }

            result.push(
                Prefixes[level],
                ...args,
            );
        }

        maxLevel = clamp(maxLevel, LogLevels.log, LogLevels.error);

        this._target[Methods[maxLevel]](...result);
    }
}
