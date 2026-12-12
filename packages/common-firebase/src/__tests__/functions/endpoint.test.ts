import {
    type EndpointContext,
    type NextFunction,
    FunctionCompositeFactory,
    SpecTo,
    useAsyncInitCompositionLoader,
} from '../../server/functions/index.js';
import { createCompositionExport, FunctionComposite, spec } from '../../functions/composite.js';
import AppHttpError from '../../server/utils/AppHttpError.js';
import { getNestedFunction, wrapEndpoint } from './config.js';
import { setTimeoutAsync } from '@zajno/common/async/timeout';
import { AuthValidator } from '../../server/functions/middleware.js';

namespace TestApi {
    const api1 = {
        foo: spec<number, number>(),
    };
    export const Api = createCompositionExport(new FunctionComposite(api1, 'broken'));
}

type TestContext = EndpointContext<{ contextParam: string }>;

describe('declaration', () => {
    const ENDPOINT = () => new FunctionCompositeFactory(TestApi.Api());

    it('doesn\'t add empty', () => {
        const v1 = ENDPOINT();
        expect(() => v1.use(null as any)).not.toThrow();
    });

    it('adds beforeAll to empty', () => {
        const v1 = ENDPOINT();
        expect(() => v1.useBeforeAll((_ctx, next) => next())).not.toThrow();
    });

    it('called in correct order', async () => {
        let str = '';
        const endpointV1 = ENDPOINT()
            .use((_ctx, next) => { str += '2'; return next(); })
            .useBeforeAll((_ctx, next) => { str += '1'; return next(); })
            .useMiddlewaresMap({
                foo: async (_ctx: EndpointContext, next: NextFunction) => {
                    str += '_4';
                    await next();
                },
            } as any)
            .useFunctionsMap({
                foo: async data => {
                    str += '_';
                    return data + 1;
                },
            });

        endpointV1.use((_ctx, next) => { str += '3'; return next(); });

        const v1 = wrapEndpoint(endpointV1);
        const fooFunc = getNestedFunction(v1, 'foo');
        await expect(fooFunc(1)).resolves.toEqual(2);

        expect(str).toEqual('12_4_3');
    });
});

describe('broken api', () => {

    test('v1 – not initialized', async () => {
        const mockMiddleware = vi.fn();
        const v1_endpoint = new FunctionCompositeFactory(TestApi.Api())
            .use((_ctx, next) => { mockMiddleware(); return next(); });

        const v1 = wrapEndpoint(v1_endpoint);
        const v1_foo = getNestedFunction(v1, 'foo');

        // throws not found – arg is null
        await expect(
            v1(null as any),
        ).rejects.toThrow('Expected fields: input');

        // throws not found – arg is empty object
        await expect(
            v1({}),
        ).rejects.toMatchObject(AppHttpError.InvalidArguments());

        // throws not found – arg is correct
        await expect(
            v1_foo(1),
        ).rejects.toThrow('Not found');

        expect(mockMiddleware).toHaveBeenCalledTimes(3);
    });

    test('v2 – now works with handler', async () => {
        const v2 = wrapEndpoint(new FunctionCompositeFactory(TestApi.Api())
            .useFunctionsMap({
                foo: async (data) => data + 1,
            }));
        const v2_foo = getNestedFunction(v2, 'foo');

        await expect(
            v2_foo(1),
        ).resolves.toEqual(2);
    });

    test('v3 – empty middleware', async () => {
        const v3 = wrapEndpoint(new FunctionCompositeFactory(TestApi.Api())
            .use(async () => { /* */ })
            .useFunctionsMap({
                foo: async (data) => data + 1,
            }),
        );
        const v3_foo = getNestedFunction(v3, 'foo');

        await expect(
            v3_foo(1),
        ).rejects.toThrow('the middleware did not call next');
    });

    test('v4 – fixed middleware', async () => {
        const v4 = wrapEndpoint(new FunctionCompositeFactory(TestApi.Api())
            .use((ctx, next) => {
                ctx.input.foo = (ctx.input.foo || 0) + 1;
                return next();
            })
            .useFunctionsMap({
                foo: async (data) => data + 1,
            }),
        );
        const v4_foo = getNestedFunction(v4, 'foo');

        await expect(
            v4_foo(1),
        ).resolves.toEqual(3);
    });

    describe('v5 - outer initialization works', () => {

        it('validates context', async () => {

            const authValidator = vi.fn(AuthValidator);
            const contextPopulist: (ctx: TestContext) => Promise<void> = vi.fn(async ctx => {
                ctx.data = {
                    ...ctx.data,
                    contextParam: 'TEST',
                };
            });
            const contextValidator = vi.fn((ctx: TestContext, next) => {
                if (ctx.data?.contextParam !== 'TEST') {
                    throw new Error('invalid context');
                }
                return next();
            });

            const fooMiddleware = vi.fn((ctx: TestContext, next) => {
                if (ctx.data?.contextParam !== 'TEST') {
                    throw new Error('[foo] invalid context');
                }
                return next();
            });
            const fooFunction = vi.fn(async (arg: number) => arg + 1);

            const populatorV5 = vi.fn(SpecTo.fullEndpoint(TestApi.Api().info, v5 => {

                v5.useHandler(authValidator)
                    .useContextPopulist(contextPopulist)
                    .use(contextValidator);

                v5.foo
                    .use(fooMiddleware)
                    .useFunction(fooFunction);

            }, null as any as { contextParam: string }));

            const v5_raw = new FunctionCompositeFactory(TestApi.Api());
            v5_raw.useHandler(authValidator)
                .useContextPopulist(contextPopulist)
                .use(contextValidator);

            useAsyncInitCompositionLoader(v5_raw, async () => {
                await setTimeoutAsync(50);
                return populatorV5;
            });

            const v5 = wrapEndpoint(v5_raw);

            await expect(v5({ foo: 111 }, { auth: { uid: '123' } }))
                .resolves.toMatchObject({ foo: 112 });

            expect(populatorV5).toHaveBeenCalled();
            expect(authValidator).toHaveBeenCalled();
            expect(contextPopulist).toHaveBeenCalled();
            expect(contextValidator).toHaveBeenCalled();
            expect(fooMiddleware).toHaveBeenCalled();
            expect(fooFunction).toHaveBeenCalled();
        });
    });
});
