// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract RecurRegistry is ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Split {
        address recipient;
        uint16 bps; // basis points, must sum to 10_000
    }

    struct Rule {
        address creator;
        address token;
        uint256 amountPerPeriod;
        uint256 periodSeconds;
        uint256 totalCap;
        uint256 spent;
        uint256 nextDueAt;
        uint256 expiresAt;
        bool active;
    }

    uint256 public constant MAX_SPLITS = 50;

    /// The shortest cadence this deployment will accept, fixed at deployment.
    /// Kept configurable so a testnet can run minutes where mainnet runs days,
    /// without the two ever diverging in logic.
    uint256 public immutable MIN_PERIOD;

    constructor(uint256 minPeriod) {
        require(minPeriod > 0, "min period must be positive");
        MIN_PERIOD = minPeriod;
    }

    mapping(uint256 => Rule) public rules;
    mapping(uint256 => Split[]) public splitsOf;
    mapping(address => uint256[]) public rulesByCreator;
    uint256 public nextRuleId;

    event RuleCreated(
        uint256 indexed ruleId,
        address indexed creator,
        address token,
        uint256 amountPerPeriod,
        uint256 periodSeconds,
        uint256 totalCap,
        uint256 expiresAt
    );

    event Executed(
        uint256 indexed ruleId,
        uint256 amount,
        uint256 spent,
        uint256 nextDueAt
    );

    event Cancelled(uint256 indexed ruleId);

    /// Emitted when a settlement lapse caused whole periods to be passed over.
    event PeriodsSkipped(
        uint256 indexed ruleId,
        uint256 periods,
        uint256 nextDueAt
    );

    function createRule(
        address token,
        uint256 amountPerPeriod,
        uint256 periodSeconds,
        uint256 totalCap,
        uint256 expiresAt,
        Split[] calldata splits
    ) external returns (uint256 ruleId) {
        require(token != address(0), "invalid token");
        require(splits.length > 0 && splits.length <= MAX_SPLITS, "invalid splits");
        require(amountPerPeriod > 0, "amount must be positive");
        require(periodSeconds >= MIN_PERIOD, "period too short");
        require(totalCap >= amountPerPeriod, "cap below period amount");
        require(expiresAt > block.timestamp, "expiry must be in future");

        // Validate splits sum to 10_000 bps
        uint256 totalBps = 0;
        for (uint256 i = 0; i < splits.length; ++i) {
            require(splits[i].recipient != address(0), "invalid recipient");
            totalBps += splits[i].bps;
        }
        require(totalBps == 10_000, "splits must sum to 10_000");

        ruleId = nextRuleId++;

        Rule storage r = rules[ruleId];
        r.creator = msg.sender;
        r.token = token;
        r.amountPerPeriod = amountPerPeriod;
        r.periodSeconds = periodSeconds;
        r.totalCap = totalCap;
        r.spent = 0;
        r.nextDueAt = block.timestamp;
        r.expiresAt = expiresAt;
        r.active = true;

        for (uint256 i = 0; i < splits.length; ++i) {
            splitsOf[ruleId].push(splits[i]);
        }

        rulesByCreator[msg.sender].push(ruleId);

        emit RuleCreated(
            ruleId,
            msg.sender,
            token,
            amountPerPeriod,
            periodSeconds,
            totalCap,
            expiresAt
        );
    }

    function execute(uint256 ruleId) external nonReentrant {
        Rule storage r = rules[ruleId];

        require(r.active, "inactive");
        require(block.timestamp >= r.nextDueAt, "not due");
        require(block.timestamp < r.expiresAt, "expired");
        require(r.spent + r.amountPerPeriod <= r.totalCap, "cap reached");

        r.spent += r.amountPerPeriod;
        r.nextDueAt += r.periodSeconds;

        // A lapse in settlement must not become a burst of payments.
        //
        // Advancing by a single period leaves a rule that went unsettled for
        // days sitting several periods in arrears, and every one of those
        // could then be claimed back to back in the same minute — draining a
        // cap that was meant to last months. Missed periods are therefore
        // passed over rather than owed: the payer agreed to a cadence, not to
        // a backlog. After this, nextDueAt is always in the future, so no
        // second payment can settle until a full period has genuinely
        // elapsed.
        if (r.nextDueAt <= block.timestamp) {
            uint256 skipped =
                (block.timestamp - r.nextDueAt) / r.periodSeconds + 1;
            r.nextDueAt += skipped * r.periodSeconds;
            emit PeriodsSkipped(ruleId, skipped, r.nextDueAt);
        }

        Split[] storage s = splitsOf[ruleId];
        uint256 distributed = 0;

        for (uint256 i = 0; i < s.length - 1; ++i) {
            uint256 cut = (r.amountPerPeriod * s[i].bps) / 10_000;
            distributed += cut;
            IERC20(r.token).safeTransferFrom(r.creator, s[i].recipient, cut);
        }

        // Final recipient absorbs remainder
        IERC20(r.token).safeTransferFrom(
            r.creator,
            s[s.length - 1].recipient,
            r.amountPerPeriod - distributed
        );

        // Deactivate if next payment would breach cap
        if (r.spent + r.amountPerPeriod > r.totalCap) {
            r.active = false;
        }

        emit Executed(ruleId, r.amountPerPeriod, r.spent, r.nextDueAt);
    }

    function cancel(uint256 ruleId) external {
        Rule storage r = rules[ruleId];
        require(r.creator != address(0), "no such rule");
        require(msg.sender == r.creator, "not creator");
        require(r.active, "already closed");
        r.active = false;
        emit Cancelled(ruleId);
    }

    function rulesOf(address creator) external view returns (uint256[] memory) {
        return rulesByCreator[creator];
    }

    function getRule(uint256 ruleId)
        external
        view
        returns (Rule memory)
    {
        return rules[ruleId];
    }

    function getSplits(uint256 ruleId)
        external
        view
        returns (Split[] memory)
    {
        return splitsOf[ruleId];
    }
}
