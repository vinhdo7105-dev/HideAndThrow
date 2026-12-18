#include "AI/HTAIController.h"
#include "HideAndThrow.h"
#include "Character/HTCharacter.h"
#include "World/HTRockPickup.h"
#include "EngineUtils.h"
#include "NavigationSystem.h"

AHTAIController::AHTAIController()
{
	PrimaryActorTick.bCanEverTick = true;
	bWantsPlayerState = true;
}

void AHTAIController::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	AHTCharacter* SelfChar = Cast<AHTCharacter>(GetPawn());
	if (!IsValid(SelfChar) || SelfChar->IsEliminated())
	{
		return;
	}

	DecisionTimer -= DeltaSeconds;
	AHTCharacter* TargetEnemy = FindBestEnemy(SelfChar);

	// Priority 1: Always restock rocks when empty
	if (SelfChar->GetCurrentRocks() <= 0)
	{
		CurrentState = EHTBotState::SeekRocks;
		SelfChar->UnCrouch();
		SelfChar->SetPeekInput(0.0f);

		if (DecisionTimer <= 0.0f)
		{
			DecisionTimer = 0.45f;
			if (AHTRockPickup* Pile = FindBestRockPile(SelfChar))
			{
				MoveToLocation(Pile->GetActorLocation(), 70.0f);
			}
		}
		return;
	}

	if (!IsValid(TargetEnemy))
	{
		SelfChar->SetPeekInput(0.0f);
		return;
	}

	const bool bCanSeeEnemy = HasLineOfSightTo(SelfChar, TargetEnemy);
	const float DistToEnemy = FVector::Dist(SelfChar->GetActorLocation(), TargetEnemy->GetActorLocation());

	// Face the opponent smoothly
	const FRotator DesiredRot = (TargetEnemy->GetActorLocation() - SelfChar->GetActorLocation()).Rotation();
	SetControlRotation(FMath::RInterpTo(GetControlRotation(), FRotator(0.0f, DesiredRot.Yaw, 0.0f), DeltaSeconds, 9.0f));

	switch (CurrentState)
	{
	case EHTBotState::SeekRocks:
		CurrentState = bCanSeeEnemy ? EHTBotState::PeekAndThrow : EHTBotState::TakeCover;
		break;

	case EHTBotState::TakeCover:
		if (DecisionTimer <= 0.0f)
		{
			DecisionTimer = FMath::FRandRange(1.0f, 1.8f);
			CurrentMoveGoal = FindTacticalCoverPoint(SelfChar, TargetEnemy);
			MoveToLocation(CurrentMoveGoal, 85.0f);
		}
		if (bCanSeeEnemy && DistToEnemy < 2200.0f)
		{
			CurrentState = EHTBotState::PeekAndThrow;
			AimChargeTimer = 0.0f;
			DesiredChargeTime = FMath::FRandRange(0.35f, 0.85f);
			PeekDirection = FMath::RandBool() ? 1.0f : -1.0f;
		}
		break;

	case EHTBotState::PeekAndThrow:
	{
		StopMovement();
		SelfChar->SetPeekInput(PeekDirection);
		if (DistToEnemy > 1100.0f && FMath::FRand() < 0.02f)
		{
			SelfChar->Crouch();
		}

		AimChargeTimer += DeltaSeconds;
		if (!bCanSeeEnemy && AimChargeTimer > 0.6f)
		{
			SelfChar->UnCrouch();
			SelfChar->SetPeekInput(0.0f);
			CurrentState = EHTBotState::Reposition;
			DecisionTimer = 0.0f;
			break;
		}

		if (AimChargeTimer >= DesiredChargeTime && bCanSeeEnemy)
		{
			const float ChargeAlpha = FMath::Clamp(DesiredChargeTime / HTConstants::MaxChargeTimeSec, 0.25f, 1.0f);
			const float ThrowSpeed = SelfChar->GetThrowSpeedForCharge(ChargeAlpha);

			FVector AimDir;
			const FVector Muzzle = SelfChar->GetThrowMuzzleLocation();
			const FVector AimTarget = TargetEnemy->GetActorLocation() + FVector(0.0f, 0.0f, 35.0f);
			if (ComputeBallisticDirection(Muzzle, AimTarget, TargetEnemy->GetVelocity(), ThrowSpeed, AimDir))
			{
				// Add slight human-like aim variance
				AimDir = FMath::VRandCone(AimDir, FMath::DegreesToRadians(3.2f));
				SelfChar->ExecuteBotThrow(AimDir, ChargeAlpha);
			}

			SelfChar->SetPeekInput(0.0f);
			SelfChar->UnCrouch();
			CurrentState = EHTBotState::Reposition;
			DecisionTimer = 0.0f;
		}
		break;
	}

	case EHTBotState::Reposition:
		if (DecisionTimer <= 0.0f)
		{
			DecisionTimer = FMath::FRandRange(1.2f, 2.0f);
			CurrentMoveGoal = FindTacticalCoverPoint(SelfChar, TargetEnemy);
			MoveToLocation(CurrentMoveGoal, 85.0f);
		}
		else if (DecisionTimer < 0.35f)
		{
			CurrentState = EHTBotState::PeekAndThrow;
			AimChargeTimer = 0.0f;
			DesiredChargeTime = FMath::FRandRange(0.35f, 0.85f);
		}
		break;
	}
}

AHTCharacter* AHTAIController::FindBestEnemy(const AHTCharacter* SelfChar) const
{
	AHTCharacter* Best = nullptr;
	float BestScore = TNumericLimits<float>::Max();

	for (TActorIterator<AHTCharacter> It(GetWorld()); It; ++It)
	{
		AHTCharacter* Candidate = *It;
		if (!IsValid(Candidate) || Candidate == SelfChar || Candidate->IsEliminated())
		{
			continue;
		}

		float Dist = FVector::Dist(SelfChar->GetActorLocation(), Candidate->GetActorLocation());
		if (HasLineOfSightTo(SelfChar, Candidate))
		{
			Dist *= 0.65f; // Prefer visible targets
		}
		if (Dist < BestScore)
		{
			BestScore = Dist;
			Best = Candidate;
		}
	}

	return Best;
}

AHTRockPickup* AHTAIController::FindBestRockPile(const AHTCharacter* SelfChar) const
{
	AHTRockPickup* Best = nullptr;
	float BestDistSq = TNumericLimits<float>::Max();

	for (TActorIterator<AHTRockPickup> It(GetWorld()); It; ++It)
	{
		AHTRockPickup* Pile = *It;
		if (!IsValid(Pile) || !Pile->IsAvailable())
		{
			continue;
		}

		const float DistSq = FVector::DistSquared(SelfChar->GetActorLocation(), Pile->GetActorLocation());
		if (DistSq < BestDistSq)
		{
			BestDistSq = DistSq;
			Best = Pile;
		}
	}

	return Best;
}

bool AHTAIController::HasLineOfSightTo(const AHTCharacter* SelfChar, const AHTCharacter* TargetChar) const
{
	if (!GetWorld() || !SelfChar || !TargetChar)
	{
		return false;
	}

	FHitResult Hit;
	FCollisionQueryParams Params;
	Params.AddIgnoredActor(SelfChar);
	Params.AddIgnoredActor(TargetChar);

	const FVector Start = SelfChar->GetActorLocation() + FVector(0.0f, 0.0f, 55.0f);
	const FVector End = TargetChar->GetActorLocation() + FVector(0.0f, 0.0f, 45.0f);

	return !GetWorld()->LineTraceSingleByChannel(Hit, Start, End, ECC_Visibility, Params);
}

bool AHTAIController::ComputeBallisticDirection(const FVector& Start, const FVector& TargetPos, const FVector& TargetVel, float ThrowSpeed, FVector& OutDir) const
{
	const float Dist = FVector::Dist(Start, TargetPos);
	const float EstTime = FMath::Clamp(Dist / FMath::Max(ThrowSpeed, 400.0f), 0.1f, 1.5f);

	const FVector LeadPos = TargetPos + TargetVel * (EstTime * 0.75f);
	const FVector Delta = LeadPos - Start;
	const float GravityCompensationZ = 0.5f * HTConstants::ThrowGravityCm * EstTime * EstTime;

	FVector AimVector = Delta + FVector(0.0f, 0.0f, GravityCompensationZ);
	if (AimVector.IsNearlyZero())
	{
		return false;
	}

	OutDir = AimVector.GetSafeNormal();
	return true;
}

FVector AHTAIController::FindTacticalCoverPoint(const AHTCharacter* SelfChar, const AHTCharacter* ThreatChar) const
{
	UNavigationSystemV1* NavSys = FNavigationSystem::GetCurrent<UNavigationSystemV1>(GetWorld());
	if (!NavSys)
	{
		return SelfChar->GetActorLocation();
	}

	FVector BestPoint = SelfChar->GetActorLocation();
	float BestScore = -1e9f;

	for (int32 i = 0; i < 8; ++i)
	{
		FNavLocation SampleLoc;
		if (!NavSys->GetRandomReachablePointInRadius(SelfChar->GetActorLocation(), 750.0f, SampleLoc))
		{
			continue;
		}

		const float DistToEnemy = FVector::Dist(SampleLoc.Location, ThreatChar->GetActorLocation());
		// Prefer medium engagement range (~8m-15m) where cover peeking shines
		float Score = -FMath::Abs(DistToEnemy - 1100.0f);

		FHitResult CoverHit;
		FCollisionQueryParams Params;
		Params.AddIgnoredActor(SelfChar);
		Params.AddIgnoredActor(ThreatChar);
		const bool bBlocked = GetWorld()->LineTraceSingleByChannel(
			CoverHit,
			SampleLoc.Location + FVector(0.0f, 0.0f, 50.0f),
			ThreatChar->GetActorLocation() + FVector(0.0f, 0.0f, 50.0f),
			ECC_Visibility,
			Params);

		if (bBlocked)
		{
			Score += 450.0f; // Strong cover bonus
		}

		if (Score > BestScore)
		{
			BestScore = Score;
			BestPoint = SampleLoc.Location;
		}
	}

	return BestPoint;
}
