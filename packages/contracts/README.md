# @biquedir/contracts

Shared application and transport contracts for BIQUEDIR.

## Boundary rules

1. This package must not import Prisma or `@biquedir/database`.
2. Database models are not API contracts.
3. EDIR contracts must not depend on EQUB contracts.
4. EQUB contracts must not depend on EDIR contracts.
5. Cross-cutting primitives belong under `shared`.
6. Product-neutral platform contracts belong under `platform`.
7. Domain contracts are introduced with their corresponding application capability; do not create speculative DTOs.
8. Runtime input validation belongs in `@biquedir/validation`; TypeScript contract types alone are not runtime validation.
9. Authentication and authorization implementation belongs in `@biquedir/auth`; contracts may describe authenticated context but do not implement authorization.
10. Contract changes must remain intentional because API, web, mobile, and worker may depend on them.